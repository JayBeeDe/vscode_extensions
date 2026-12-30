import * as vscode from 'vscode';
import { SIDE_BAR_VIEW } from '../provider/sideBar';

export function colorPaletteOf(editor) {
  return vscode.workspace
    .getConfiguration('foss-mermaid', editor.document.uri)
    .get('colorPalette');
}

export function sendColorPalette(editor) {
  editor.panel.webview.postMessage({ type: 'colorPalette', colors: colorPaletteOf(editor) });
}

export function openPaletteSetting() {
  return vscode.commands.executeCommand(
    'workbench.action.openSettings', 'foss-mermaid.colorPalette'
  );
}

function editLocation() {
  return vscode.workspace.getConfiguration('foss-mermaid').get('editLocation');
}

export function sendEditLocation(editor) {
  editor.panel.webview.postMessage({ type: 'editLocation', location: editLocation() });
}

// Changes the setting where it is set: in the workspace if it is there, else for
// the user.
export async function toggleEditLocation() {
  const config = vscode.workspace.getConfiguration('foss-mermaid');
  const location = editLocation() === 'sideBar' ? 'window' : 'sideBar';
  const { workspaceValue } = config.inspect('editLocation') || {};
  await config.update('editLocation', location, workspaceValue === undefined
    ? vscode.ConfigurationTarget.Global : vscode.ConfigurationTarget.Workspace);
  if (location === 'sideBar') {
    // Show the section, leaving the focus on the diagram.
    await vscode.commands.executeCommand(SIDE_BAR_VIEW + '.focus', { preserveFocus: true });
  }
}
