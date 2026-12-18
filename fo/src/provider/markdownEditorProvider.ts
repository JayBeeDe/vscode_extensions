import { adjustImgPath, getWorkspacePath } from '@/common/fileUtil';
import { isAbsolute, parse, resolve } from 'path';
import * as vscode from 'vscode';
import { extensionResource, getExtensionResourceRoots, readExtensionText } from '@/common/extensionResource';
import { ensureParentDirectory } from '@/common/workspaceFs';
import { Handler } from '../common/handler';
import { Util } from '../common/util';
import { Holder } from '../service/markdown/holder';
import { MarkdownService } from '../service/markdownService';
import { Global, i18n } from '@/common/global';
import { bindTheme, getTheme } from '@/common/theme';
import { bindOutline } from './outlineView';
import { trackDocumentLoading, trackMermaidLoading, trackTextDocumentSaving, withLoadingOverlay } from '@/common/loadingStatus';
import { getMessages, resolveLanguage } from '@/i18n';
import { openWikiLink } from '@/service/markdown/wikilink';
import {
    broadcastToMarkdownWebviews,
    consumePendingBlockScroll,
    registerMarkdownWebview,
    unregisterMarkdownWebview,
} from '@/service/markdown/blockScroll';
import { parseWebviewResourceUri } from '@/common/webviewUri';
import { consumePendingMatch, openInEditor, openMarkdownAsText } from '@/service/markdown/searchReveal';
import { ExternalChangeMonitor, getKnownContent, setKnownContent } from '@/common/externalChange';
import { showNotification } from '@/common/notify';
import { folderHasMarkdownReadme, folderOfView, folderViewUri, isFolder, openFolderView, openInPlaceOf, previousFolderOf } from '@/service/markdown/folderView';

async function exists(uri: vscode.Uri): Promise<boolean> {
    try {
        await vscode.workspace.fs.stat(uri);
        return true;
    } catch {
        return false;
    }
}

/** A local link's target is missing: an error with the path it resolved to, and a button to copy it */
async function showLinkNotFound(target: vscode.Uri) {
    const path = target.scheme === 'file' ? target.fsPath : target.toString();
    const copy = i18n('markdown.copyPath');
    if (await vscode.window.showErrorMessage(i18n('markdown.linkNotFound', { path }), copy) === copy) {
        await vscode.env.clipboard.writeText(path);
    }
}

function getRuntimePlatform(): string {
    if (typeof process !== 'undefined' && process.platform) {
        return process.platform;
    }
    return 'web';
}

export interface MarkdownEditorProviderOptions {
    isWeb?: boolean;
}

const MARKDOWN_SYNC_CONFIG_KEYS = [
    'editMode',
    'theme',
    'codeMirrorTheme',
    'mermaidTheme',
] as const;

type MarkdownSyncConfigKey = typeof MARKDOWN_SYNC_CONFIG_KEYS[number];

/** The editor's display settings, sent together as `editorSettings` */
const EDITOR_SETTING_KEYS = [
    'uiFontSize',
    'editorFontSize',
    'editorFontFamily',
    'boldColor',
    'pageWidth',
    'editorLineHeight',
    'codeFontFamily',
    'codeBlockMaxHeight',
    'imageMaxWidth',
    'imageMaxHeight',
] as const;

function getEditorSettings(config: vscode.WorkspaceConfiguration) {
    return {
        ...Object.fromEntries(EDITOR_SETTING_KEYS.map(key => [key, config.get(key)])),
        // VS Code's own: the room under the last line, for Markdown files
        scrollBeyondLastLine: vscode.workspace.getConfiguration('editor', { languageId: 'markdown' }).get<boolean>('scrollBeyondLastLine', true),
    };
}

/**
 * support view and edit office files.
 */
export class MarkdownEditorProvider implements vscode.CustomTextEditorProvider {

    private static legacyGlobalStatePurged = false;

    private countStatus: vscode.StatusBarItem;
    /** the panel whose line and character count is shown */
    private countOwner: Handler | undefined;

    constructor(
        private context: vscode.ExtensionContext, private options: MarkdownEditorProviderOptions = {}
    ) {
        this.countStatus = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
        this.context.subscriptions.push(this.countStatus);
        this.purgeLegacyGlobalState();
        MarkdownEditorProvider.registerConfigSync(this.context);
    }

    static registerConfigSync(context: vscode.ExtensionContext): void {
        if (MarkdownEditorProvider.configSyncRegistered) {
            return;
        }
        MarkdownEditorProvider.configSyncRegistered = true;
        context.subscriptions.push(
            vscode.workspace.onDidChangeConfiguration((event) => {
                const config = vscode.workspace.getConfiguration('foss-office.markdown');
                const patch: Partial<Record<MarkdownSyncConfigKey | 'editorSettings', unknown>> = {};
                let changed = false;
                for (const key of MARKDOWN_SYNC_CONFIG_KEYS) {
                    if (event.affectsConfiguration(`foss-office.markdown.${key}`)) {
                        patch[key] = config.get(key);
                        changed = true;
                    }
                }
                if (EDITOR_SETTING_KEYS.some(key => event.affectsConfiguration(`foss-office.markdown.${key}`))
                    || event.affectsConfiguration('editor.scrollBeyondLastLine', { languageId: 'markdown' })) {
                    patch.editorSettings = getEditorSettings(config);
                    changed = true;
                }
                if (changed) {
                    broadcastToMarkdownWebviews('markdownConfig', patch);
                }
            }),
        );
    }

    private static configSyncRegistered = false;

    private purgeLegacyGlobalState() {
        if (MarkdownEditorProvider.legacyGlobalStatePurged) {
            return;
        }
        MarkdownEditorProvider.legacyGlobalStatePurged = true;
        const state = this.context.globalState;
        for (const key of state.keys()) {
            if (key.startsWith('scrollTop_')) {
                void state.update(key, undefined);
            }
        }
    }

    private getFolders(): vscode.Uri[] {
        if (vscode.env.uiKind === vscode.UIKind.Web) {
            return [];
        }
        const data = [];
        for (let i = 65; i <= 90; i++) {
            data.push(vscode.Uri.file(`${String.fromCharCode(i)}:/`))
        }
        return data;
    }

    private getWorkspaceUriByFileUtil(uri: vscode.Uri): vscode.Uri | undefined {
        const workspacePath = getWorkspacePath(uri);
        if (!workspacePath) {
            return undefined;
        }
        return vscode.Uri.file(workspacePath);
    }

    resolveCustomTextEditor(document: vscode.TextDocument, webviewPanel: vscode.WebviewPanel, token: vscode.CancellationToken): void | Thenable<void> {
        // console.log('schema', document.uri.scheme, document.uri.path, document.uri.query);
        const uri = document.uri;
        const webview = webviewPanel.webview;
        // a folder view's links and images are the real folder's
        const folderPath = folderOfView(uri) ?? vscode.Uri.joinPath(uri, '..')
        webview.options = {
            enableScripts: true,
            localResourceRoots: [
                ...getExtensionResourceRoots(this.context),
                folderPath,
                ...(vscode.workspace.workspaceFolders?.map(folder => folder.uri) ?? []),
                vscode.Uri.file("/"),
                ...this.getFolders(),
            ],
        }
        const handler = Handler.bind(webviewPanel, uri);
        trackDocumentLoading(handler, uri);
        trackMermaidLoading(handler, uri);
        bindOutline(handler, uri);
        const savingTracker = trackTextDocumentSaving(handler, uri);
        webviewPanel.onDidDispose(() => savingTracker.dispose());
        void this.handleMarkdown(document, handler, folderPath);
        handler.on('developerTool', () => vscode.commands.executeCommand('workbench.action.toggleDevTools'))
    }

    private async handleMarkdown(document: vscode.TextDocument, handler: Handler, folderPath: vscode.Uri) {

        const uri = document.uri;
        const webview = handler.panel.webview;
        // a folder view (folderView.ts) is read-only: its relative links start from the real folder
        const readOnly = !!folderOfView(uri);
        const linkBaseUri = readOnly ? vscode.Uri.joinPath(folderPath, uri.path.slice(uri.path.lastIndexOf('/') + 1)) : uri;

        let content = document.getText();
        const contextUri = extensionResource(this.context, 'resource', 'markdown');
        const rootPath = webview.asWebviewUri(contextUri).toString();

        Holder.activeDocument = document;
        handler.panel.onDidChangeViewState(e => {
            Holder.activeDocument = e.webviewPanel.visible ? document : Holder.activeDocument
            if (e.webviewPanel.active) {
                this.countOwner = handler;
                this.updateCount(content, handler)
                this.countStatus.show()
            } else if (this.countOwner === handler) {
                this.countOwner = undefined;
                this.countStatus.hide()
            }
        });

        let documentSyncTimer: ReturnType<typeof setTimeout> | undefined;
        let pendingDocumentSync: string | undefined;
        // texts we are writing to the document: their change events are our own echo, even when
        // newer keystrokes have arrived meanwhile
        const appliedTexts = new Set<string>();
        const flushDocumentSync = async () => {
            if (documentSyncTimer) {
                clearTimeout(documentSyncTimer);
                documentSyncTimer = undefined;
            }
            if (pendingDocumentSync === undefined) {
                return;
            }
            const nextContent = pendingDocumentSync;
            pendingDocumentSync = undefined;
            content = nextContent;
            appliedTexts.add(nextContent);
            try {
                await this.updateTextDocument(document, nextContent);
            } finally {
                setTimeout(() => appliedTexts.delete(nextContent), 0);
            }
        };
        const scheduleDocumentSync = (newContent: string) => {
            pendingDocumentSync = newContent;
            content = newContent;
            this.updateCount(content, handler);
            if (documentSyncTimer) {
                clearTimeout(documentSyncTimer);
            }
            // the first edit of a clean document is written at once: VS Code then knows it is
            // dirty and asks before closing, even right after typing
            if (!document.isDirty && !appliedTexts.size) {
                void flushDocumentSync();
                return;
            }
            // Debounce to avoid triggering VS Code built-in mermaid-markdown-features
            // re-parsing on every keystroke (ANTLR token recognition errors in console).
            documentSyncTimer = setTimeout(() => void flushDocumentSync(), 400);
        };
        const externalChanges = readOnly ? undefined : this.watchExternalChanges(document, handler, {
            shown: () => content,
            show: (text) => {
                content = text;
                this.updateCount(content, handler);
                handler.emit("reload", text);
            },
            cancelPendingEdits: () => {
                clearTimeout(documentSyncTimer);
                documentSyncTimer = undefined;
                pendingDocumentSync = undefined;
            },
        });
        const config = vscode.workspace.getConfiguration("foss-office.markdown");
        registerMarkdownWebview(uri, handler);
        bindTheme(handler);
        handler.panel.onDidDispose(() => {
            externalChanges?.dispose();
            void flushDocumentSync();
            unregisterMarkdownWebview(uri, handler);
            if (this.countOwner === handler) {
                this.countOwner = undefined;
                this.countStatus.hide();
            }
        });
        handler.on("init", async () => {
            const workspaceUri = this.getWorkspaceUriByFileUtil(linkBaseUri);
            // a folder's listing without a README.md or README.markdown has no outline to show: the
            // sidebar stays closed, whatever foss-office.markdown.sidebar says
            const viewedFolder = folderOfView(uri);
            const noOutline = !!viewedFolder && !await folderHasMarkdownReadme(viewedFolder);
            handler.emit("open", {
                content, rootPath,
                workspaceBaseUrl: workspaceUri ? webview.asWebviewUri(workspaceUri).toString().replace(/\?.+$/, '') : '',
                documentCacheId: `${uri.scheme}:${uri.toString()}`,
                // the first heading of a file that has none (markdownlint MD041)
                fileName: uri.path.slice(uri.path.lastIndexOf('/') + 1),
                pendingFragment: consumePendingBlockScroll(uri),
                // a search result clicked in the Search view: the editor's find bar shows it
                pendingMatch: consumePendingMatch(uri),
                // a PDF or DOCX export started from another panel
                exporting: MarkdownService.exporting,
                config: { ...this.getMarkdownWebviewConfig(config), readOnly, ...(noOutline ? { sidebar: 'none' } : {}) },
            })
            this.countOwner = handler;
            this.updateCount(content, handler)
            this.countStatus.show()
        }).on("externalUpdate", async e => {
            // our own edits come back here with the same text; anything else (save participants
            // trimming whitespace, other editors of this window) is applied to the webview
            const updatedText = e.document.getText()?.replace(/\r/g, '');
            if (content == updatedText || appliedTexts.has(updatedText)) return;
            if (externalChanges && await externalChanges.isReloadFromDisk()) {
                // VS Code reloaded the file another program changed: shown when the panel is active
                return;
            }
            // the text may have changed again meanwhile
            const latest = document.getText().replace(/\r/g, '');
            if (content == latest || appliedTexts.has(latest)) return;
            content = latest;
            this.updateCount(content, handler)
            handler.emit("update", latest)
        }).on("fileChange", () => {
            externalChanges?.check();
        }).on("command", (command) => {
            vscode.commands.executeCommand(command)
        }).on("searchTag", (tag: string) => {
            if (!tag) return;
            void vscode.commands.executeCommand('workbench.action.findInFiles', {
                query: `#${tag}`,
                triggerSearch: true,
                filesToInclude: '*.md,*.markdown',
            });
        }).on("openLink", async (link: string | { uri: string; newTab?: boolean }) => {
            const linkUri = typeof link === 'string' ? link : link.uri;
            // from a folder's view, a link takes its place, unless asked in a new tab (Ctrl+click)
            const replacing = readOnly && !(typeof link === 'object' && link.newTab) ? uri : undefined;
            if (linkUri.startsWith('wiki:')) {
                await openWikiLink(linkBaseUri, linkUri);
                return;
            }
            const localUri = parseWebviewResourceUri(linkUri, linkBaseUri, this.getWorkspaceUriByFileUtil(linkBaseUri));
            if (localUri && !await exists(localUri.with({ query: '', fragment: '' }))) {
                // a wrong local link: say where it led, the path one click away to check it
                void showLinkNotFound(localUri.with({ query: '', fragment: '' }));
            } else if (localUri && await isFolder(localUri.with({ query: '', fragment: '' }))) {
                // a folder: its files and subfolders, then its README; from a folder's view, in its place.
                // Taking a folder page's place, the new page links back to it ("Previous"), once:
                // following that link opens the page without a "Previous" of its own
                const target = localUri.with({ query: '', fragment: '' });
                const previous = previousFolderOf(uri);
                const goingBack = !!previous && folderViewUri(previous).toString() === folderViewUri(target).toString();
                void openFolderView(localUri, replacing, replacing && !goingBack ? folderOfView(uri) : undefined);
            } else if (localUri) {
                // from a folder's view, the file takes its place
                void openInPlaceOf(replacing, viewColumn => openInEditor(localUri, viewColumn));
            } else {
                vscode.env.openExternal(vscode.Uri.parse(linkUri));
            }
        }).on("editorFontSize", (size: unknown) => {
            // ctrl/⌘+wheel in the editor
            if (typeof size === "number") {
                Global.updateConfig("markdown.editorFontSize", size);
            }
        }).on("editMode", (mode: string) => {
            if (mode === "wysiwyg" || mode === "ir") {
                Global.updateConfig("markdown.editMode", mode);
            }
        }).on("img", async (payload) => {
            const imgData: string = typeof payload === 'string' ? payload : payload.data;
            const ext: string = typeof payload === 'string' ? 'png' : (payload.ext || 'png');
            const imageMarkdown = await this.saveImageAndBuildMarkdown(uri, imgData, ext);
            if (imageMarkdown) {
                handler.emit('insertImageMarkdown', imageMarkdown);
            }
        }).on("editInVSCode", (full: boolean) => {
            const side = full ? vscode.ViewColumn.Active : vscode.ViewColumn.Beside;
            void openMarkdownAsText(uri, side);
        }).on("save", (newContent) => {
            // every edit counts, also those typed right after Ctrl+S
            if (readOnly) return;
            if (newContent === content && pendingDocumentSync === undefined) return;
            scheduleDocumentSync(newContent);
        }).on("doSave", async (saveContent) => {
            if (readOnly) return;
            pendingDocumentSync = saveContent;
            content = saveContent;
            await flushDocumentSync();
            this.updateCount(content, handler);
            vscode.commands.executeCommand('workbench.action.files.save');
        }).on("export", async (option) => {
            // a folder view has no file on disk to export
            if (readOnly) return;
            // the export reads the file: write the latest edits to it first
            await flushDocumentSync();
            await document.save();
            await new MarkdownService(this.context).exportMarkdown(uri, option)
        }).on('importMermaid', async () => {
            // the toolbar's Mermaid button, Alt+click: a .mmd file, its text sent back to be checked and inserted
            if (readOnly) return;
            const [file] = await vscode.window.showOpenDialog({
                canSelectFiles: true,
                canSelectFolders: false,
                canSelectMany: false,
                defaultUri: vscode.Uri.joinPath(uri, '..'),
                title: i18n('markdown.importMermaidTitle'),
                filters: { [i18n('markdown.mermaidFiles')]: ['mmd', 'mermaid'] },
            }) ?? [];
            if (!file) return;
            const name = file.path.split('/').pop() ?? file.path;
            let code: string;
            try {
                code = new TextDecoder('utf-8', { fatal: true }).decode(await vscode.workspace.fs.readFile(file));
            } catch {
                void vscode.window.showErrorMessage(i18n('markdown.mermaidUnreadable', { name }));
                return;
            }
            handler.emit('importedMermaid', { name, code });
        }).on('importMermaidInvalid', ({ name, error }: { name: string; error: string }) => {
            void vscode.window.showErrorMessage(i18n('markdown.mermaidInvalid', { name, error }));
        }).on('notify', showNotification).on('developerTool', () => {
            vscode.commands.executeCommand('workbench.action.toggleDevTools')
        }).on('openExternal', (url: string) => {
            if (url) {
                vscode.env.openExternal(vscode.Uri.parse(url));
            }
        })

        // without a workspace folder the document's folder stays the base, not the disk root
        const workspacePath = Global.getConfig('markdown.workspacePathAsImageBasePath') ? getWorkspacePath(folderPath) : '';
        const basePath = workspacePath ? vscode.Uri.file(workspacePath) : folderPath;
        const baseUrl = webview.asWebviewUri(basePath).toString().replace(/\?.+$/, '').replace('https://git', 'https://file');
        const indexHtml = await readExtensionText(this.context, 'resource', 'markdown', 'index.html');
        webview.html = withLoadingOverlay(Util.buildPath(
            indexHtml.replace("{{baseUrl}}", baseUrl), webview, contextUri
        ), uri);
    }

    /**
     * The file changed on disk by another VS Code window or another program (externalChange.ts).
     * VS Code owns the text document: it reloads it by itself when it has no unsaved changes, and
     * keeps them otherwise; the webview is told only when the panel is active.
     */
    private watchExternalChanges(document: vscode.TextDocument, handler: Handler, view: { shown(): string; show(text: string): void; cancelPendingEdits(): void }) {
        const uri = document.uri;
        const normalize = (text: string) => text.replace(/\r/g, '');
        const readDisk = async () => {
            try {
                return normalize(new TextDecoder().decode(await vscode.workspace.fs.readFile(uri)));
            } catch {
                return undefined;
            }
        };
        /** The next change of the document's text, or nothing after `ms`. */
        const nextChange = (ms: number) => new Promise<void>(resolve => {
            const timer = setTimeout(done, ms);
            const subscription = vscode.workspace.onDidChangeTextDocument(e => {
                if (e.document === document && e.contentChanges.length) done();
            });
            function done() {
                clearTimeout(timer);
                subscription.dispose();
                resolve();
            }
        });
        let reloading = false;
        /** Make the document match the disk through VS Code (it reads the file with its encoding), then show it. */
        const revertAndShow = async () => {
            reloading = true;
            try {
                // the edits not yet written to the document are dropped too
                view.cancelPendingEdits();
                const disk = await readDisk();
                const changed = disk !== undefined && normalize(document.getText()) !== disk ? nextChange(2000) : undefined;
                await vscode.commands.executeCommand('workbench.action.files.revert', uri).then(undefined, () => undefined);
                await changed;
                // VS Code did not reload it: the text on disk, read as UTF-8
                view.show(!document.isDirty ? normalize(document.getText()) : disk ?? normalize(document.getText()));
            } finally {
                reloading = false;
            }
        };
        let saving: ReturnType<typeof setTimeout> | undefined;
        const monitor = new ExternalChangeMonitor({
            uri,
            panel: handler.panel,
            readDisk,
            shown: view.shown,
            // VS Code reloaded the document (a change already acted on in another panel of this file)
            stale: () => !document.isDirty && normalize(document.getText()) !== view.shown(),
            isDirty: () => document.isDirty,
            isSaving: () => !!saving,
            reload: async () => {
                // VS Code reloads a document without unsaved changes by itself: it may have done it already
                const text = normalize(document.getText());
                if (text !== view.shown() && !document.isDirty) {
                    view.show(text);
                    return;
                }
                await revertAndShow();
            },
            discardAndReload: revertAndShow,
        });
        const subscriptions = [
            // a save of this window writes the file: no external change
            vscode.workspace.onWillSaveTextDocument(e => {
                if (e.document !== document) return;
                clearTimeout(saving);
                // a save that fails fires no did-save
                saving = setTimeout(() => { saving = undefined; monitor.check(); }, 30_000);
            }),
            vscode.workspace.onDidSaveTextDocument(async saved => {
                if (saved !== document) return;
                setKnownContent(uri, await readDisk());
                clearTimeout(saving);
                saving = undefined;
                monitor.check();
            }),
        ];
        // what is on disk now; with a backup restored (hot exit), the document has unsaved changes over it
        if (getKnownContent(uri) === undefined) {
            void readDisk().then(text => {
                if (getKnownContent(uri) === undefined) setKnownContent(uri, text);
            });
        }
        return {
            check: () => monitor.check(),
            /**
             * The document changed without unsaved changes: VS Code reloaded it from disk, changed by
             * another program, or it went back to its saved text in this window (undo, revert).
             */
            isReloadFromDisk: async () => {
                if (reloading) return true;
                if (document.isDirty) return false;
                const known = getKnownContent(uri);
                if (known !== undefined && normalize(document.getText()) === known) return false;
                monitor.check();
                return true;
            },
            dispose: () => {
                clearTimeout(saving);
                subscriptions.forEach(s => s.dispose());
                monitor.dispose();
            },
        };
    }

    private getMarkdownWebviewConfig(configuration: vscode.WorkspaceConfiguration) {
        const markdownConfiguration = vscode.workspace.getConfiguration("markdown");
        return {
            editMode: configuration.get<string>("editMode", "wysiwyg"),
            sidebar: configuration.get<string>("sidebar", "auto"),
            theme: getTheme(),
            pageTheme: configuration.get<string>("theme", "auto"),
            codeMirrorTheme: configuration.get<string>("codeMirrorTheme", "auto"),
            mermaidTheme: configuration.get<string>("mermaidTheme", "auto"),
            waitForAllMermaidDiagrams: configuration.get<boolean>("waitForAllMermaidDiagrams", false),
            editorSettings: getEditorSettings(configuration),
            markdown: {
                math: {
                    macros: markdownConfiguration.get<Record<string, string>>("math.macros", {}),
                },
                useObsidianTags: configuration.get<boolean>("useObsidianTags", false),
            },
            language: vscode.env.language,
            // the editor's strings in the VS Code language, English filling in the missing ones
            i18n: getMessages(resolveLanguage(vscode.env.language)).markdown,
            isWeb: this.options.isWeb,
            isDev: this.context.extensionMode === vscode.ExtensionMode.Development,
        };
    }

    private async saveImageAndBuildMarkdown(
        documentUri: vscode.Uri,
        imageData: string | Uint8Array,
        ext: string,
    ): Promise<string | undefined> {
        const { relPath, fullPath } = adjustImgPath(documentUri, ext);
        const imagePath = isAbsolute(fullPath) ? fullPath : `${resolve(documentUri.fsPath, "..")}/${relPath}`.replace(/\\/g, "/");
        // the image goes next to the document, on the document's own file system (vscode-vfs...)
        const imageUri = documentUri.scheme === 'file'
            ? vscode.Uri.file(imagePath)
            : (isAbsolute(fullPath)
                ? documentUri.with({ path: fullPath.replace(/\\/g, '/'), query: '', fragment: '' })
                : vscode.Uri.joinPath(documentUri, '..', relPath));
        await ensureParentDirectory(imageUri);
        const bytes = typeof imageData === 'string'
            ? Uint8Array.from(Buffer.from(imageData, 'binary'))
            : imageData;
        await vscode.workspace.fs.writeFile(imageUri, bytes);
        const fileName = parse(relPath).name;
        const adjustRelPath = imageUri.scheme === 'file' ? await MarkdownService.imgExtGuide(imagePath, relPath) : relPath;
        return `![${fileName}](${adjustRelPath})`;
    }

    private updateCount(content: string, handler: Handler) {
        // only the panel the count belongs to
        if (this.countOwner && this.countOwner !== handler) return;
        this.countStatus.text = i18n('markdown.statusBar', { lines: content.split(/\r\n|\r|\n/).length, chars: content.length })
    }

    private updateTextDocument(document: vscode.TextDocument, content: string) {
        const normalized = content.replace(/\r/g, '');
        if (document.getText().replace(/\r/g, '') === normalized) {
            return Promise.resolve(true);
        }
        const edit = new vscode.WorkspaceEdit();
        edit.replace(document.uri, new vscode.Range(0, 0, document.lineCount, 0), normalized);
        return vscode.workspace.applyEdit(edit);
    }

}
