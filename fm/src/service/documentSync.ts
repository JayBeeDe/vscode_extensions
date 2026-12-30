import * as vscode from 'vscode';
import { editors } from './editors';
import { checkSoon } from './problems';
import { i18n } from './i18n';

// Canvas <-> document

// The page works with "\n" line ends and without the final line breaks.
export function normalizeCode(text) {
  return text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
}

export function sendCodeToPage(editor) {
  const code = normalizeCode(editor.document.getText());
  if (code === editor.pageCode) return;
  editor.pageCode = code;
  editor.panel.webview.postMessage({ type: 'setCode', code });
}

export function sendHistory(editor) {
  const { undo, redo } = editor.history;
  editor.panel.webview.postMessage({ type: 'history', undo, redo });
}

export function writeCode(editor, code) {
  editor.pageCode = normalizeCode(code);
  const wanted = editor.pageCode;
  editor.pending++;
  editor.queue = editor.queue.then(async () => {
    try {
      const change = smallestChange(editor.document.getText(), wanted);
      if (change) {
        const edit = new vscode.WorkspaceEdit();
        edit.replace(editor.document.uri, change.range, change.text);
        if (!(await vscode.workspace.applyEdit(edit))) {
          vscode.window.showErrorMessage(i18n('writeFailed'));
        }
      }
    } finally {
      editor.pending--;
    }
    // Catch up with anything typed in the text editor meanwhile.
    if (!editor.pending) sendCodeToPage(editor);
  });
  return editor.queue;
}

// Replace only the part that differs, so the text editor keeps its cursor and
// scroll position. Returns null when there is nothing to change.
function smallestChange(documentText, code) {
  const before = documentText.replace(/\r\n?/g, '\n');
  if (normalizeCode(before) === code) return null;
  const after = code + (before ? /\n*$/.exec(before)[0] : '\n');
  const max = Math.min(before.length, after.length);
  let start = 0;
  while (start < max && before[start] === after[start]) start++;
  let end = 0;
  while (end < max - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  // Never cut a surrogate pair (emoji) in two.
  if (start && /[\ud800-\udbff]/.test(before[start - 1])) start--;
  if (end && /[\udc00-\udfff]/.test(before[before.length - end])) end--;
  const position = (offset) => {
    const lines = before.slice(0, offset).split('\n');
    return new vscode.Position(lines.length - 1, lines[lines.length - 1].length);
  };
  return {
    range: new vscode.Range(position(start), position(before.length - end)),
    text: after.slice(start, after.length - end),
  };
}

export function onDocumentChange(event) {
  if (!event.contentChanges.length) return;
  if (event.document.languageId === 'mermaid') checkSoon();
  for (const editor of editors.values()) {
    if (editor.document !== event.document) continue;
    const text = event.document.getText();
    const h = editor.history;
    if (event.reason === vscode.TextDocumentChangeReason.Undo) {
      h.undo = text !== h.first;
      h.redo = true;
    } else if (event.reason === vscode.TextDocumentChangeReason.Redo) {
      h.undo = true;
      h.redo = text !== h.latest;
    } else {
      h.latest = text;
      h.undo = true;
      h.redo = false;
    }
    sendHistory(editor);
    if (!editor.pending) sendCodeToPage(editor);
  }
}
