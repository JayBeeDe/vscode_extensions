import * as vscode from 'vscode';
import { lint } from './lint';
import { normalizeCode } from './documentSync';
import { hasDiagram } from './editors';

// Mermaid's errors, shown in the Problems tab and the text editor.
export let diagnostics: vscode.DiagnosticCollection = null;
let context: vscode.ExtensionContext = null;
export function createDiagnostics(extensionContext: vscode.ExtensionContext) {
  context = extensionContext;
  diagnostics = vscode.languages.createDiagnosticCollection('mermaid');
  return diagnostics;
}

// Files open in the text editor without their diagram are checked here; the
// others by their diagram, which reports what it could not draw.
const checkedVersions = new Map(); // uri -> version of the text last checked
let checkTimer = null;

export function checkSoon() {
  clearTimeout(checkTimer);
  checkTimer = setTimeout(checkTexts, 250);
}

function isShownAsText(document) {
  const uri = document.uri.toString();
  return vscode.window.tabGroups.all.some((g) => g.tabs.some((t) =>
    t.input instanceof vscode.TabInputText && t.input.uri.toString() === uri));
}

export async function checkTexts() {
  for (const document of vscode.workspace.textDocuments) {
    if (document.languageId !== 'mermaid') continue;
    const uri = document.uri.toString();
    if (hasDiagram(document)) {
      checkedVersions.delete(uri);
    } else if (!isShownAsText(document)) {
      checkedVersions.delete(uri);
      diagnostics.delete(document.uri);
    } else if (checkedVersions.get(uri) !== document.version) {
      const { version } = document;
      checkedVersions.set(uri, version);
      const code = normalizeCode(document.getText());
      // An empty file is a diagram not started yet, not a mistake.
      const problem = code.trim() ? await lint(context, code) : null;
      const current = !document.isClosed && document.version === version;
      if (current && !hasDiagram(document) && isShownAsText(document)) {
        showProblem(document, problem);
      }
    }
  }
}

export function forgetText(document) {
  checkedVersions.delete(document.uri.toString());
  if (!hasDiagram(document)) diagnostics.delete(document.uri);
}

// Mermaid stops at the first error, so a diagram has one problem at most.
export function showProblem(document, problem) {
  if (!problem) {
    diagnostics.delete(document.uri);
    return;
  }
  const line = document.lineAt(Math.min(Math.max(problem.line || 1, 1), document.lineCount) - 1);
  const diagnostic = new vscode.Diagnostic(
    new vscode.Range(
      line.lineNumber, line.firstNonWhitespaceCharacterIndex,
      line.lineNumber, line.text.trimEnd().length),
    String(problem.message),
    vscode.DiagnosticSeverity.Error
  );
  diagnostic.source = 'Mermaid';
  diagnostics.set(document.uri, [diagnostic]);
}

// A diagram in a preview tab would be replaced by the text opened from the
// Problems tab: keep the tab of a diagram that has a problem.
export function keepTabWithProblem(editor) {
  if (editor.panel.active && diagnostics.has(editor.document.uri)) {
    vscode.commands.executeCommand('workbench.action.keepEditor');
  }
}
