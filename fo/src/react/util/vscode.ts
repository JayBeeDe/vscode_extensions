import { useEffect, useState } from 'react';

const vscode = window['acquireVsCodeApi']?.();
export { vscode as vscodeApi };
const postMessage = (message) => { if (vscode) { vscode.postMessage(message) } }

const events = {}
/** how many times the file was sent (`open`): a reload is one more */
let opens = 0;
const openListeners = new Set<(count: number) => void>();
function receive({ data }) {
    if (!data)
        return;
    if (events[data.type]) {
        events[data.type](data.content);
    }
    if (data.type === 'open') {
        opens++;
        openListeners.forEach(listener => listener(opens));
    }
}
window.addEventListener('message', receive)
const isMac = navigator.userAgent.includes('Mac OS');
window.addEventListener('keydown', e => {
    if (isMac && isCompose(e) && (e.altKey || e.code == 'KeyW')) {
        e.preventDefault()
    }
}, isMac ? true : undefined)

const getVscodeEvent = () => {
    return {
        on(event: string, data) {
            events[event] = data
            return this;
        },
        emit(event: string, data?: any) {
            postMessage({ type: event, content: data })
        }
    }
}
export const handler = getVscodeEvent();

export type NotifyLevel = 'info' | 'warning' | 'error';

/** Shows a message as a VS Code notification (src/common/notify.ts), not as a popup drawn in the page. */
export function notify(level: NotifyLevel, text: string) {
    handler.emit('notify', { level, text });
}

let confirmId = 0;
const pendingConfirms = new Map<number, (index: number) => void>();

/**
 * Asks a question in VS Code's modal message box, the operating system's own one by default
 * (src/common/notify.ts). Resolves to the index of the button picked, or -1 for Cancel.
 */
export function confirmInVSCode(text: string, buttons: string[], detail?: string): Promise<number> {
    if (pendingConfirms.size === 0) {
        handler.on('confirmAnswer', (answer?: { id?: number, index?: number }) => {
            const resolve = answer?.id === undefined ? undefined : pendingConfirms.get(answer.id);
            if (!resolve) return;
            pendingConfirms.delete(answer.id);
            resolve(typeof answer.index === 'number' ? answer.index : -1);
        });
    }
    const id = ++confirmId;
    return new Promise<number>((resolve) => {
        pendingConfirms.set(id, resolve);
        handler.emit('confirm', { id, text, detail, buttons });
    });
}

/**
 * Answer the host's save requests (Ctrl+S, save on close, hot-exit backup). `save` must emit
 * `save` with the content; `backup` asks for the content without any dialog.
 */
export function onSaveRequest(save: (backup: boolean) => unknown) {
    handler.on('saveRequest', async (request?: { backup?: boolean }) => {
        try {
            await save(!!request?.backup);
        } catch (error) {
            console.error(error);
        } finally {
            handler.emit('saveRequestDone');
        }
    });
}

/**
 * Shows or hides the loading screen the extension puts in every viewer's page
 * (src/common/loadingStatus.ts), and tells the extension, which shows the load in the status bar.
 */
export function setDocumentLoading(loading: boolean) {
    document.getElementById('office-loading')?.classList.toggle('office-loading--done', !loading);
    handler.emit('loadingState', loading);
}

/**
 * Tells the extension the viewer builds the file's content, so that the status bar shows
 * "Saving spreadsheet test.csv..." from now on; the extension ends it once the file is written.
 */
export function beginDocumentSaving() {
    handler.emit('saving', true);
}

/** Ends the saving status when building the content failed: nothing is written. */
export function cancelDocumentSaving() {
    handler.emit('saving', false);
}

/**
 * Keeps the loading screen in step with a viewer's `loading` state. A reload (the file changed on
 * disk) shows the loading screen as soon as the file arrives (loadingStatus.ts): it is told again
 * after each `open`, since a quick load sets `loading` to true and back to false within one render.
 */
export function useDocumentLoading(loading: boolean) {
    const [opened, setOpened] = useState(opens);
    useEffect(() => {
        openListeners.add(setOpened);
        return () => { openListeners.delete(setOpened); };
    }, []);
    useEffect(() => setDocumentLoading(loading), [loading, opened]);
}

export function isCompose(e) {
    return e.metaKey || e.ctrlKey;
}

/**
 * VS Code's webview listens to keydown on the page's window (registered before the page loads, and
 * blind to preventDefault) and forwards the key to the workbench: Ctrl+B would bold the text and
 * also toggle the side bar. A formatting shortcut a viewer's editor handled (default prevented)
 * stops here, on the document, so it never reaches that window listener. The editors' handlers sit
 * on the document or below it.
 */
const isFormattingShortcut = (e: KeyboardEvent) =>
    isCompose(e) && !e.altKey && !e.shiftKey && ['KeyB', 'KeyI', 'KeyU'].includes(e.code);
document.addEventListener('keydown', e => {
    if (e.defaultPrevented && isFormattingShortcut(e)) e.stopPropagation();
});

window.addEventListener('keydown', e => {
    if (e.code == 'F12') handler.emit('developerTool')
    else if ((isCompose(e) && e.code == 'KeyV')) e.preventDefault()  // VS Code bug: with a Hebrew keyboard, paste happens twice
})