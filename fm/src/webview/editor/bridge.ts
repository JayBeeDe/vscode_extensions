// Connects the page to the extension host, see setupPanel in provider/diagramEditor.ts.
import { syntaxProblem } from '../canvas/render';
import { requestRefit } from '../canvas/viewport';
import { setColorPalette } from '../fields/colors';
import { finishRename } from '../items/rename';
import { applyItem, deleteItem, setEditLocation } from '../items/selection';
import { detectTypeKey, previousType, syncTypeFromCode } from '../toolbar/diagramType';
import { clearUndo, suppressNextInput } from '../toolbar/history';
import { flashSaveButton, insertSaveButton } from '../toolbar/saveButton';
import { vscode } from '../vscodeApi';
import { codeEl } from './dom';
import { host } from './host';
import { hideLoadingWhenDrawn } from './loading';

function fireInput() {
  codeEl.dispatchEvent(new Event('input', { bubbles: true }));
}

// Skip the initial-load snapshot so undo doesn't step back to the page's
// default starter the user never asked for.
function applyInitial() {
  const initialCode = document.body.dataset.initialCode;
  if (!initialCode) return;
  suppressNextInput();
  codeEl.value = initialCode;
  requestRefit();
  syncTypeFromCode();
  fireInput();
  clearUndo();
}

function save() {
  vscode.postMessage({ type: 'save', code: codeEl.value });
}

// Cmd/Ctrl+S goes through the page, so that a diagram not written to its
// document yet (the starter of an empty file) is saved too.
function installSaveShortcut() {
  window.addEventListener('keydown', (e) => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && !e.shiftKey && !e.altKey && (e.key === 's' || e.key === 'S')) {
      e.preventDefault(); e.stopPropagation();
      finishRename(true);
      save();
    }
  }, true);
}

// The page sets its code from many places, so watch the property itself and
// send each new value, once per burst, to be written to the document.
let lastCode = null;
let codeTimer: any = 0;
function sendCode() {
  codeTimer = 0;
  const code = codeEl.value;
  if (code === lastCode) return;
  lastCode = code;
  vscode.postMessage({ type: 'edit', code });
}
function watchCode() {
  const native = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
  lastCode = codeEl.value;
  Object.defineProperty(codeEl, 'value', {
    configurable: true,
    get: () => native.get.call(codeEl),
    set: (v) => {
      native.set.call(codeEl, v);
      if (!codeTimer) codeTimer = setTimeout(sendCode, 0);
    },
  });
}

// The page reports after each render whether Mermaid accepted the code.
function sendProblem() {
  vscode.postMessage({ type: 'syntax', problem: syntaxProblem || null });
}

// confirm() is blocked in webviews: ask the host for a native dialog.
const pendingConfirms = {};
let nextConfirmId = 1;

function provideHost() {
  // Undo and redo are those of the document, shared with its text editor.
  host.history = (action) => {
    if (codeTimer) { clearTimeout(codeTimer); sendCode(); }
    vscode.postMessage({ type: action });
  };
  host.editPalette = () => vscode.postMessage({ type: 'editPalette' });
  // The selected item, edited in the side bar when the setting says so.
  host.toggleEditLocation = () => vscode.postMessage({ type: 'toggleEditLocation' });
  host.showItem = (item) => vscode.postMessage({ type: 'item', item });
  host.focusItem = () => vscode.postMessage({ type: 'focusItem' });
  host.confirm = (message, detail, action) => new Promise((resolve) => {
    const requestId = nextConfirmId++;
    pendingConfirms[requestId] = resolve;
    vscode.postMessage({ type: 'confirm', requestId, message, detail, action });
  });
}

function onMessage(event) {
  const msg = event.data || {};
  if (msg.type === 'setCode') {
    lastCode = msg.code;
    codeEl.value = msg.code;
    if (detectTypeKey(msg.code) !== previousType) syncTypeFromCode();
    fireInput();
  } else if (msg.type === 'colorPalette') {
    setColorPalette(msg.colors);
  } else if (msg.type === 'editLocation') {
    setEditLocation(msg.location);
  } else if (msg.type === 'applyItem') {
    applyItem(msg.id, msg.values);
  } else if (msg.type === 'deleteItem') {
    deleteItem(msg.id);
  } else if (msg.type === 'requestSave') {
    save();
  } else if (msg.type === 'history') {
    (document.getElementById('undo-btn') as HTMLButtonElement).disabled = !msg.undo;
    (document.getElementById('redo-btn') as HTMLButtonElement).disabled = !msg.redo;
  } else if (msg.type === 'confirmResult') {
    const resolveConfirm = pendingConfirms[msg.requestId];
    delete pendingConfirms[msg.requestId];
    if (resolveConfirm) resolveConfirm(!!msg.ok);
  } else if (msg.type === 'saveResult') {
    flashSaveButton(msg.ok);
  }
}

function onReady() {
  // Not sooner: the page has just drawn its starter diagram, which is not the file's.
  window.addEventListener('vsx-syntax', sendProblem);
  applyInitial();
  hideLoadingWhenDrawn();
  insertSaveButton(save);
  installSaveShortcut();
  watchCode();
  vscode.postMessage({ type: 'ready' });
}

export function connectToVsCode() {
  document.getElementById('syntax-error-link').addEventListener('click', () => {
    vscode.postMessage({
      type: 'showProblem', code: codeEl.value, hasLine: !!(syntaxProblem && syntaxProblem.line),
    });
  });
  document.getElementById('show-code-btn').addEventListener('click', () => {
    vscode.postMessage({ type: 'showCode', code: codeEl.value });
  });
  // VS Code sends clicked links to the system browser: stop the click before
  // it sees it, and have the host open the page in the built-in browser.
  const docsLink = document.getElementById('docs-link') as HTMLAnchorElement;
  docsLink.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    vscode.postMessage({ type: 'openDocs', url: docsLink.href });
  });

  provideHost();
  window.addEventListener('message', onMessage);
  if (document.readyState === 'complete') onReady();
  else window.addEventListener('load', onReady);
}
