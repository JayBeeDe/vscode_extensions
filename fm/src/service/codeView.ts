import * as vscode from 'vscode';
import { editors } from './editors';
import { diagnostics } from './problems';

const CODE_BELOW = { orientation: 1, groups: [{ size: 0.7 }, { size: 0.3 }] };

// A click in the Problems tab opens the text editor at the error, since the
// diagram editor is not available from there (see "when" in package.json). VS
// Code puts it over the diagram: move it to the code's group, or below.
let movingCode = false;

export async function onTextEditorsShown(textEditors) {
  if (movingCode) return;
  for (const editor of editors.values()) {
    const { document, panel } = editor;
    const [problem] = diagnostics.get(document.uri) || [];
    const opened = problem && textEditors.find((t) =>
      t.document === document &&
      t.viewColumn === panel.viewColumn &&
      t.selection.start.isEqual(problem.range.start));
    if (!opened) continue;
    movingCode = true;
    try {
      const codeGroup = findCodeGroup(editor);
      const alone = vscode.window.tabGroups.all.length === 1;
      // The move commands act on the focused editor.
      await vscode.window.showTextDocument(document, {
        viewColumn: panel.viewColumn, preview: false, selection: problem.range,
      });
      if (codeGroup) {
        await vscode.commands.executeCommand('moveActiveEditor', {
          to: 'position', by: 'group', value: codeGroup.viewColumn,
        });
      } else {
        await vscode.commands.executeCommand('workbench.action.moveEditorToBelowGroup');
        if (alone) await vscode.commands.executeCommand('vscode.setEditorLayout', CODE_BELOW);
      }
      // Again, now that the text editor has its final size.
      const start = problem.range.start;
      const code = await vscode.window.showTextDocument(document, {
        preview: false, selection: new vscode.Range(start, start),
      });
      code.revealRange(problem.range, vscode.TextEditorRevealType.InCenter);
    } finally {
      movingCode = false;
    }
    return;
  }
}

// The group, other than the diagram's, whose tabs include the document's text.
function findCodeGroup({ document, panel }) {
  const uri = document.uri.toString();
  return vscode.window.tabGroups.all.find((g) =>
    g.viewColumn !== panel.viewColumn && g.tabs.some((t) =>
      t.input instanceof vscode.TabInputText && t.input.uri.toString() === uri));
}

// Open the document in VS Code's text editor, below the diagram, or go to the
// one already open. `selection`, when given, is selected and scrolled to.
export async function showCode(editor, selection?: vscode.Range) {
  const { document } = editor;
  const open = findCodeGroup(editor);
  let viewColumn;
  if (open) {
    viewColumn = open.viewColumn;
  } else if (vscode.window.tabGroups.all.length === 1) {
    await vscode.commands.executeCommand('vscode.setEditorLayout', CODE_BELOW);
    viewColumn = vscode.ViewColumn.Two;
  } else {
    await vscode.commands.executeCommand('workbench.action.newGroupBelow');
    viewColumn = vscode.ViewColumn.Active;
  }
  const code = await vscode.window.showTextDocument(document, { viewColumn, preview: false, selection });
  if (selection) code.revealRange(selection, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
}
