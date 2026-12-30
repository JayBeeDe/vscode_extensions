import * as vscode from 'vscode';
import { i18n } from './i18n';
import { fileNameOf } from './imageExport';

/** "Loading Diagram flowchart.mmd...", on the page's loading screen and in the status bar. */
export function loadingLabel(uri: vscode.Uri): string {
  return i18n('loading', { name: fileNameOf(uri) });
}

/** Shows that a diagram is loading in the status bar, until the function returned is called. */
export function showLoadingStatus(uri: vscode.Uri): () => void {
  let end: () => void;
  const done = new Promise<void>((resolve) => { end = resolve; });
  void vscode.window.withProgress(
    { location: vscode.ProgressLocation.Window, title: loadingLabel(uri) }, () => done);
  return end;
}
