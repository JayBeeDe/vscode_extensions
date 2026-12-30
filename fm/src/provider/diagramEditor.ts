import * as vscode from 'vscode';
import { buildEditorHtml, loadPage, webviewRoot } from './webviewPage';
import { focusSideBar, setLastActiveEditor, showItemInSideBar } from './sideBar';
import { showCode } from '../service/codeView';
import { normalizeCode, sendCodeToPage, sendHistory, writeCode } from '../service/documentSync';
import { editors } from '../service/editors';
import { i18n } from '../service/i18n';
import { handleSaveFile } from '../service/imageExport';
import { loadingLabel, showLoadingStatus } from '../service/loadingStatus';
import { checkTexts, diagnostics, keepTabWithProblem, showProblem } from '../service/problems';
import {
  openPaletteSetting, sendColorPalette, sendEditLocation, toggleEditLocation,
} from '../service/settings';

// Webview panels

// simpleBrowser.show opens VS Code's integrated browser, or the older Simple
// Browser tab in versions without it. If it is disabled, fall back to the
// system browser.
async function openInBuiltInBrowser(url) {
  if (!url.startsWith('https://')) return;
  try {
    await vscode.commands.executeCommand('simpleBrowser.show', url);
  } catch (_) {
    await vscode.env.openExternal(vscode.Uri.parse(url));
  }
}

let nextEditorId = 1;

// Wire the editor webview of a document into the panel VS Code gives us. The
// document holds the diagram: edits on the canvas are written to it, and its
// changes (text editor, undo, other tools) are drawn on the canvas.
function setupPanel(context, panel, document) {
  const text = document.getText();
  const editor = {
    id: nextEditorId++,
    panel,
    document,
    pageCode: normalizeCode(text),
    pending: 0,
    queue: Promise.resolve(),
    history: { first: text, latest: text, undo: false, redo: false },
    item: null, // the selected item, when it is edited in the side bar
  };
  editors.set(panel, editor);
  if (panel.active) setLastActiveEditor(editor);
  const endLoadingStatus = showLoadingStatus(document.uri);
  panel.onDidDispose(() => {
    endLoadingStatus();
    editors.delete(panel);
    showItemInSideBar();
    checkTexts();
  });
  panel.onDidChangeViewState(() => {
    if (panel.active) setLastActiveEditor(editor);
    showItemInSideBar();
    keepTabWithProblem(editor);
  });

  panel.webview.onDidReceiveMessage(async (msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'ready') {
      sendCodeToPage(editor);
      sendHistory(editor);
      sendColorPalette(editor);
      sendEditLocation(editor);
    } else if (msg.type === 'loaded') {
      endLoadingStatus();
    } else if (msg.type === 'edit') {
      await writeCode(editor, String(msg.code));
    } else if (msg.type === 'syntax') {
      await editor.queue;
      showProblem(document, msg.problem);
      keepTabWithProblem(editor);
    } else if (msg.type === 'showProblem') {
      await writeCode(editor, String(msg.code));
      const [problem] = diagnostics.get(document.uri) || [];
      await showCode(editor, msg.hasLine && problem ? problem.range : undefined);
    } else if (msg.type === 'undo' || msg.type === 'redo') {
      await editor.queue;
      await vscode.commands.executeCommand(msg.type);
    } else if (msg.type === 'save') {
      await writeCode(editor, String(msg.code));
      // The command rather than document.save(): for a new diagram it also
      // replaces the untitled tab with the saved file's.
      await vscode.commands.executeCommand('workbench.action.files.save');
      postSaveResult(panel, !document.isDirty);
    } else if (msg.type === 'showCode') {
      await writeCode(editor, String(msg.code));
      await showCode(editor);
    } else if (msg.type === 'saveFile') {
      await handleSaveFile(msg, document);
    } else if (msg.type === 'confirm') {
      const action = String(msg.action);
      const choice = await vscode.window.showWarningMessage(
        String(msg.message),
        { modal: true, detail: String(msg.detail || '') },
        action
      );
      panel.webview.postMessage({
        type: 'confirmResult',
        requestId: msg.requestId,
        ok: choice === action,
      });
    } else if (msg.type === 'editPalette') {
      await openPaletteSetting();
    } else if (msg.type === 'toggleEditLocation') {
      await toggleEditLocation();
    } else if (msg.type === 'item') {
      editor.item = msg.item;
      showItemInSideBar();
    } else if (msg.type === 'focusItem') {
      await focusSideBar();
    } else if (msg.type === 'openDocs') {
      await openInBuiltInBrowser(String(msg.url));
    } else if (msg.type === 'saveError') {
      vscode.window.showErrorMessage(
        i18n('export.imageFailed', { error: msg.message || i18n('export.unknownError') })
      );
    }
  });

  // An empty file opens on the bundled starter diagram, which is written to
  // the document at the first edit or save.
  panel.webview.html = buildEditorHtml(
    context, panel.webview, editor.pageCode.trim() ? editor.pageCode : '', loadingLabel(document.uri));
}

// Custom editor: .mmd / .mermaid open in the visual editor on double-click

export const MMD_EDITOR_VIEW_TYPE = 'foss-mermaid.mmdEditor';

export class MermaidFileEditorProvider {
  constructor(private context: vscode.ExtensionContext) {}

  async resolveCustomTextEditor(document, webviewPanel) {
    let closed = false;
    webviewPanel.onDidDispose(() => { closed = true; });
    await loadPage(this.context, 'editor.html');
    if (closed) return;
    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: [webviewRoot(this.context)],
    };
    setupPanel(this.context, webviewPanel, document);
  }
}

function postSaveResult(panel, ok) {
  try { panel.webview.postMessage({ type: 'saveResult', ok: !!ok }); } catch (_) { /* panel may be disposed */ }
}

// A new diagram is an untitled document: VS Code asks where to save it.
export async function newDiagram() {
  const document = await vscode.workspace.openTextDocument({ language: 'mermaid', content: '' });
  // The diagram editor is not available while the Problems tab has the focus.
  await vscode.commands.executeCommand('workbench.action.focusActiveEditorGroup');
  await vscode.commands.executeCommand('vscode.openWith', document.uri, MMD_EDITOR_VIEW_TYPE);
}
