import * as vscode from 'vscode';
import { buildSideBarHtml, loadPage, webviewRoot } from './webviewPage';
import { editors } from '../service/editors';
import { colorPaletteOf, openPaletteSetting } from '../service/settings';

// Side bar: the "Mermaid Editor" section, which edits the item selected in the
// diagram when the editLocation setting is "sideBar" (see "when" in package.json)

export const SIDE_BAR_VIEW = 'foss-mermaid.item';
let lastActiveEditor = null;
export function setLastActiveEditor(editor) { lastActiveEditor = editor; }
export let sideBar = null; // { view, ready, shown, focusOwed }

export async function resolveSideBar(context, view) {
  let closed = false;
  view.onDidDispose(() => { closed = true; });
  await loadPage(context, 'sidebar.html');
  if (closed) return;
  sideBar = { view, ready: false, shown: undefined, focusOwed: false };
  const own = sideBar;
  view.onDidDispose(() => { if (sideBar === own) sideBar = null; });
  view.webview.options = { enableScripts: true, localResourceRoots: [webviewRoot(context)] };
  view.webview.onDidReceiveMessage(async (msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'ready') { // also when shown again after being hidden
      own.ready = true;
      own.shown = undefined;
      showItemInSideBar();
      return;
    }
    if (msg.type === 'editPalette') {
      await openPaletteSetting();
      return;
    }
    // The diagram may not be the current one any more.
    const editor = Array.from(editors.values()).find((e) => e.id === msg.editorId);
    if (!editor) return;
    const { webview } = editor.panel;
    if (msg.type === 'apply') webview.postMessage({ type: 'applyItem', id: msg.id, values: msg.values });
    else if (msg.type === 'delete') webview.postMessage({ type: 'deleteItem', id: msg.id });
    else if (msg.type === 'save') webview.postMessage({ type: 'requestSave' });
  });
  view.webview.html = buildSideBarHtml(context, view.webview);
}

// The item selected in the last active diagram, as long as it can be seen.
export function showItemInSideBar() {
  if (!sideBar || !sideBar.ready) return;
  const editor = lastActiveEditor;
  const current = editor && editors.has(editor.panel) && editor.panel.visible;
  const item = current ? editor.item : null;
  if (item !== sideBar.shown) {
    sideBar.shown = item;
    sideBar.view.webview.postMessage({
      type: 'item',
      editorId: item ? editor.id : 0,
      item,
      palette: item ? colorPaletteOf(editor) : [],
    });
  }
  if (item && sideBar.focusOwed) {
    sideBar.focusOwed = false;
    sideBar.view.webview.postMessage({ type: 'focus' });
  }
}

// Open the section if needed, with the cursor in its first field.
export async function focusSideBar() {
  await vscode.commands.executeCommand(SIDE_BAR_VIEW + '.focus');
  if (!sideBar) return;
  sideBar.focusOwed = true;
  showItemInSideBar();
}
