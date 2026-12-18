import * as vscode from 'vscode';
import { i18n } from './global';

/**
 * What happens when the file open in a panel is changed on disk by another VS Code window or
 * another program (git, a script, LibreOffice, a sync client), the same for every editor and viewer:
 *
 * - only the active panel (the one the text cursor is in) acts; another one keeps the change pending
 *   until it becomes active, the latest change only;
 * - a panel that becomes active reads its file again, also when no change was reported (VS Code
 *   for the web may report none);
 * - without unsaved changes, a notification says so and the file is reloaded;
 * - with unsaved changes, the user chooses between keeping them (the next save overwrites the file)
 *   and loading the new version (losing them).
 *
 * A change is acted on only when the content on disk differs from the one this VS Code window knows
 * for the file: the one it loaded, saved, or was told about. A file touched without its content
 * changing, our own save seen by the file watcher, or several events for one change, do nothing.
 */

/** Wait for the file to be quiet: a tool writing it in several goes, or a save's many events. */
const SETTLE_MS = 300;

/** The content each file is known to have on disk in this window: a fingerprint, by uri. */
const knownContents = new Map<string, string>();
/** The files this window is writing: their watcher events wait for the write to end. */
const writing = new Map<string, number>();
/** The monitors of each file, told when a write of this window ends. */
const monitors = new Map<string, Set<ExternalChangeMonitor>>();

/** The fingerprint of some bytes: their length and SHA-256, or a 64-bit FNV-1a where there is no Web Crypto. */
export async function fingerprint(bytes: Uint8Array): Promise<string> {
    const subtle = (globalThis as { crypto?: { subtle?: SubtleCrypto } }).crypto?.subtle;
    if (subtle) {
        const digest = new Uint8Array(await subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
        return `${bytes.byteLength}:${Array.from(digest, b => b.toString(16).padStart(2, '0')).join('')}`;
    }
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < bytes.length; i++) {
        h1 = Math.imul(h1 ^ bytes[i], 0x01000193) >>> 0;
        h2 = Math.imul(h2 ^ bytes[i], 0x811c9dc5) >>> 0;
    }
    return `${bytes.byteLength}:${h1.toString(16)}${h2.toString(16)}`;
}

/** This window knows `uri` holds this content on disk: it loaded it, wrote it, or chose to keep its own. */
export function setKnownContent(uri: vscode.Uri, content: string | undefined) {
    if (content === undefined) {
        knownContents.delete(uri.toString());
    } else {
        knownContents.set(uri.toString(), content);
    }
}

export function getKnownContent(uri: vscode.Uri): string | undefined {
    return knownContents.get(uri.toString());
}

/**
 * Run a write of this window to `uri`: its content is known before the first byte is written, and
 * the file's changes seen meanwhile (a write in several goes) are checked only once it is done.
 */
export async function ownWrite<T>(uri: vscode.Uri, content: string, write: () => Thenable<T> | Promise<T>): Promise<T> {
    const key = uri.toString();
    const previous = knownContents.get(key);
    knownContents.set(key, content);
    writing.set(key, (writing.get(key) ?? 0) + 1);
    try {
        return await write();
    } catch (error) {
        // nothing (or not all) was written: what is on disk is still what it was
        if (knownContents.get(key) === content) {
            setKnownContent(uri, previous);
        }
        throw error;
    } finally {
        const count = (writing.get(key) ?? 1) - 1;
        if (count > 0) {
            writing.set(key, count);
        } else {
            writing.delete(key);
            monitors.get(key)?.forEach(monitor => monitor.check());
        }
    }
}

function isWriting(uri: vscode.Uri) {
    return writing.has(uri.toString());
}

export interface ExternalChangeTarget {
    uri: vscode.Uri;
    panel: vscode.WebviewPanel;
    /** the fingerprint of the content on disk, undefined when it can't be read (deleted, moved) */
    readDisk(): Promise<string | undefined>;
    /** the fingerprint of the content shown, when it may differ from the known one */
    shown?(): string | undefined;
    isDirty(): boolean;
    /** show the content on disk (no unsaved changes) */
    reload(): Promise<void>;
    /** drop the unsaved changes and show the content on disk */
    discardAndReload(): Promise<void>;
    /** the content shown is behind the document, which already holds the content on disk */
    stale?(): boolean;
    /** a save of this window is running (it will make the disk match) */
    isSaving?(): boolean;
}

export class ExternalChangeMonitor implements vscode.Disposable {

    private timer: ReturnType<typeof setTimeout> | undefined;
    /** a change was seen on disk and not acted on yet */
    private pending = false;
    private processing = false;
    private disposed = false;
    private readonly subscriptions: vscode.Disposable[] = [];

    constructor(private readonly target: ExternalChangeTarget) {
        const key = target.uri.toString();
        if (!monitors.has(key)) monitors.set(key, new Set());
        monitors.get(key)!.add(this);
        let wasActive = target.panel.active;
        this.subscriptions.push(target.panel.onDidChangeViewState(e => {
            const active = e.webviewPanel.active;
            if (active && !wasActive) {
                // the tab comes to the front: the file is read again, also when no change was
                // reported (VS Code for the web may report none)
                this.pending = true;
                this.schedule(0);
            }
            wasActive = active;
        }));
    }

    /** The file may have changed on disk: check it once it is quiet. */
    check() {
        this.pending = true;
        this.schedule(SETTLE_MS);
    }

    private schedule(delay: number) {
        if (this.disposed) return;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.process(), delay);
    }

    private async process() {
        const { target } = this;
        if (this.disposed || !this.pending || this.processing) return;
        // our own write or save: checked again when it ends
        if (isWriting(target.uri) || target.isSaving?.()) return;
        const disk = await target.readDisk();
        if (this.disposed) return;
        if (disk === undefined) {
            // deleted or moved: nothing to load (yet); a file put back is seen by the watcher
            this.pending = false;
            return;
        }
        const known = getKnownContent(target.uri);
        if (known === undefined) {
            // the panel is still loading the file: what it loads is what is on disk now
            setKnownContent(target.uri, disk);
            this.pending = false;
            return;
        }
        if (disk === known || disk === target.shown?.()) {
            setKnownContent(target.uri, disk);
            if (target.stale?.()) {
                // the change was already announced by another panel of this file: shown without a
                // notification, once this one is active
                if (target.panel.active) {
                    this.pending = false;
                    await this.run(() => target.reload());
                }
                return;
            }
            this.pending = false;
            return;
        }
        if (!target.panel.active) {
            // acted on when the panel becomes active, with what is on disk then
            return;
        }
        this.pending = false;
        await this.run(() => this.act(disk));
    }

    private async run(action: () => Promise<void>) {
        this.processing = true;
        try {
            await action();
        } finally {
            this.processing = false;
            if (this.pending) this.schedule(SETTLE_MS);
        }
    }

    private async act(disk: string) {
        const { target } = this;
        const name = target.uri.path.slice(target.uri.path.lastIndexOf('/') + 1);
        if (!target.isDirty()) {
            setKnownContent(target.uri, disk);
            void vscode.window.showInformationMessage(i18n('externalChange.reloaded', { name }));
            await target.reload();
            return;
        }
        const keep = i18n('externalChange.keepMine');
        const load = i18n('externalChange.loadNew');
        // a notification (bottom right), as VS Code's own "the content of the file is newer": the
        // editor stays usable meanwhile
        const choice = await vscode.window.showWarningMessage(
            `${i18n('externalChange.conflict', { name })} ${i18n('externalChange.conflictDetail')}`,
            keep, load,
        );
        if (this.disposed) return;
        // the file may have changed again while the user was choosing: the latest content counts
        const latest = await target.readDisk() ?? disk;
        setKnownContent(target.uri, latest);
        if (choice === load) {
            await target.discardAndReload();
        }
        // "Keep my changes", or the notification closed: the next save writes them over the file
    }

    dispose() {
        this.disposed = true;
        clearTimeout(this.timer);
        this.subscriptions.forEach(s => s.dispose());
        const key = this.target.uri.toString();
        const set = monitors.get(key);
        set?.delete(this);
        if (!set?.size) {
            monitors.delete(key);
            knownContents.delete(key);
        }
    }
}
