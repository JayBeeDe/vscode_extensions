import * as vscode from 'vscode';
import {
  MMD_EDITOR_VIEW_TYPE, MermaidFileEditorProvider, newDiagram,
} from './provider/diagramEditor';
import { SIDE_BAR_VIEW, resolveSideBar, showItemInSideBar, sideBar } from './provider/sideBar';
import { onTextEditorsShown } from './service/codeView';
import { onDocumentChange } from './service/documentSync';
import { editors } from './service/editors';
import { checkSoon, createDiagnostics, forgetText } from './service/problems';
import { sendColorPalette, sendEditLocation } from './service/settings';

// Extension entry point

export function activate(context) {
  context.subscriptions.push(
    createDiagnostics(context),
    vscode.commands.registerCommand('foss-mermaid.open', newDiagram),
    vscode.workspace.onDidChangeTextDocument(onDocumentChange),
    vscode.workspace.onDidOpenTextDocument(checkSoon), // also a change of language
    vscode.workspace.onDidCloseTextDocument(forgetText),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('foss-mermaid.colorPalette')) {
        editors.forEach(sendColorPalette);
        if (sideBar) sideBar.shown = undefined;
        showItemInSideBar();
      }
      if (e.affectsConfiguration('foss-mermaid.editLocation')) {
        editors.forEach(sendEditLocation);
      }
    }),
    vscode.window.registerWebviewViewProvider(SIDE_BAR_VIEW, {
      resolveWebviewView: (view) => resolveSideBar(context, view),
    }),
    vscode.window.tabGroups.onDidChangeTabs(checkSoon),
    vscode.window.onDidChangeVisibleTextEditors(onTextEditorsShown),
    // The cursor is placed on the error just after the text editor shows up.
    vscode.window.onDidChangeTextEditorSelection((e) => {
      const byUser = e.kind === vscode.TextEditorSelectionChangeKind.Mouse ||
        e.kind === vscode.TextEditorSelectionChangeKind.Keyboard;
      if (!byUser) onTextEditorsShown([e.textEditor]);
    }),
    vscode.window.registerCustomEditorProvider(
      MMD_EDITOR_VIEW_TYPE,
      new MermaidFileEditorProvider(context),
      { webviewOptions: { retainContextWhenHidden: true } }
    )
  );
  checkSoon(); // text editors restored with the window
}

export function deactivate() {}
