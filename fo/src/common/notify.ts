import * as vscode from 'vscode';
import type { Handler } from './handler';

export type NotifyLevel = 'info' | 'warning' | 'error';

/** A message a webview asks VS Code to show as one of its notifications (`notify`). */
export interface NotifyPayload {
    level?: NotifyLevel;
    text?: string;
}

/** Shows a webview's message as a VS Code notification, instead of a popup drawn in the page. */
export function showNotification(payload: NotifyPayload | undefined) {
    const text = payload?.text?.trim();
    if (!text) {
        return;
    }
    switch (payload?.level) {
        case 'error':
            void vscode.window.showErrorMessage(text);
            break;
        case 'warning':
            void vscode.window.showWarningMessage(text);
            break;
        default:
            void vscode.window.showInformationMessage(text);
    }
}

/** A question a webview asks in a modal message box (`confirm`): it gets back the index of the button picked. */
interface ConfirmPayload {
    id: number;
    text: string;
    detail?: string;
    buttons: string[];
}

/**
 * Asks a webview's question in VS Code's modal message box, which is the operating system's own
 * message box when `window.dialogStyle` is `native` (the default); VS Code adds Cancel. The answer
 * goes back as `confirmAnswer`: the index of the button picked, -1 for Cancel.
 */
export async function askConfirmation(handler: Handler, payload: ConfirmPayload) {
    const buttons = payload.buttons ?? [];
    const choice = await vscode.window.showWarningMessage(payload.text, { modal: true, detail: payload.detail }, ...buttons);
    handler.emit('confirmAnswer', { id: payload.id, index: choice === undefined ? -1 : buttons.indexOf(choice) });
}
