import { Global } from '@/common/global';
import { Handler } from '@/common/handler';
import * as vscode from 'vscode';

const CLOCK_FORMAT = 'presentation.clockFormat';
const SIDEBAR = 'presentation.sidebar';

/**
 * `foss-office.presentation.clockFormat`: the pattern of the clock under the slide list, or `auto`
 * (also when empty) to follow the VS Code language. A webview only knows that language, not the
 * OS regional format.
 */
export function getPresentationClockFormat(): string {
    const value = vscode.workspace.getConfiguration('foss-office').get(CLOCK_FORMAT);
    return typeof value === 'string' && value.trim() ? value : 'auto';
}

/** `foss-office.presentation.sidebar`: whether the viewer shows its slide side bar (on unless `false`). */
export function getPresentationSidebar(): boolean {
    return vscode.workspace.getConfiguration('foss-office').get(SIDEBAR) !== false;
}

/**
 * Sends `presentationClockFormat` and `presentationSidebar` to the viewer whenever their setting
 * changes, and turns `foss-office.presentation.sidebar` off or on in the user settings when the
 * viewer's sidebar is dragged closed (`presentationSidebarOff`) or open (`presentationSidebarOn`).
 */
export function bindPresentationSettings(handler: Handler) {
    const subscription = vscode.workspace.onDidChangeConfiguration((change) => {
        if (change.affectsConfiguration(`foss-office.${CLOCK_FORMAT}`)) {
            handler.emit('presentationClockFormat', getPresentationClockFormat());
        }
        if (change.affectsConfiguration(`foss-office.${SIDEBAR}`)) {
            handler.emit('presentationSidebar', getPresentationSidebar());
        }
    });
    handler.panel.onDidDispose(() => subscription.dispose());
    handler.on('presentationSidebarOff', async () => {
        await Global.updateConfig(SIDEBAR, false);
    });
    handler.on('presentationSidebarOn', async () => {
        await Global.updateConfig(SIDEBAR, true);
    });
}
