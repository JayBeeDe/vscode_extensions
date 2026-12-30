import { host } from '../editor/host';
import { renderSoon } from '../canvas/render';
import { codeEl } from '../editor/dom';
import { modalBackdrop } from '../items/modal';
import { renaming } from '../items/rename';
import { detectTypeKey, previousType, syncTypeFromCode } from './diagramType';

// Code editor sync
codeEl.addEventListener('input', renderSoon);

// Undo / Redo
//   - snapshot of codeEl.value pushed on each meaningful mutation
//   - user typing is debounced (one snapshot per ~500ms idle), programmatic
//     edits (drag, modal apply, delete, reset, ...) snapshot immediately
//   - native textarea undo history is wiped by every programmatic value
//     assignment, so we own Cmd/Ctrl+Z entirely
const _vsxUndoBtn = document.getElementById('undo-btn') as HTMLButtonElement;
const _vsxRedoBtn = document.getElementById('redo-btn') as HTMLButtonElement;
const UNDO_LIMIT  = 200;
const UNDO_DEBOUNCE_MS = 500;

let _vsxUndoStack    = [];
let _vsxRedoStack    = [];
let _vsxLastSnapshot = '';
let _vsxTypingTimer  = null;
let _vsxApplyingHistory = false;   // suppress snapshots during undo/redo restoration
let _vsxSuppressNext = false;      // skip the next input event (used by bridge when loading a file)

function _vsxUpdateUndoBtns() {
  if (host.history) return; // the host sets them
  if (_vsxUndoBtn) _vsxUndoBtn.disabled = _vsxUndoStack.length === 0;
  if (_vsxRedoBtn) _vsxRedoBtn.disabled = _vsxRedoStack.length === 0;
}

export function _vsxFlushTypingTimer() {
  if (_vsxTypingTimer) { clearTimeout(_vsxTypingTimer); _vsxTypingTimer = null; _vsxSnapshot(); }
}

export function _vsxSnapshot() {
  if (_vsxApplyingHistory) return;
  const current = codeEl.value;
  if (current === _vsxLastSnapshot) return;
  _vsxUndoStack.push(_vsxLastSnapshot);
  if (_vsxUndoStack.length > UNDO_LIMIT) _vsxUndoStack.shift();
  _vsxRedoStack = [];
  _vsxLastSnapshot = current;
  _vsxUpdateUndoBtns();
}

function _vsxApplyValue(next) {
  _vsxApplyingHistory = true;
  codeEl.value = next;
  codeEl.dispatchEvent(new Event('input', { bubbles: true }));
  _vsxLastSnapshot = next;
  _vsxApplyingHistory = false;
  // Undoing a type switch brings back the other type's menu entry and palette.
  if (detectTypeKey(next) !== previousType) syncTypeFromCode();
  _vsxUpdateUndoBtns();
}

// In VS Code the file's own history is used, through the host bridge, so the
// canvas and the text editor share one undo.
function vsxUndo() {
  if (host.history) { host.history('undo'); return; }
  _vsxFlushTypingTimer();
  if (_vsxUndoStack.length === 0) return;
  _vsxRedoStack.push(codeEl.value);
  if (_vsxRedoStack.length > UNDO_LIMIT) _vsxRedoStack.shift();
  _vsxApplyValue(_vsxUndoStack.pop());
}

function vsxRedo() {
  if (host.history) { host.history('redo'); return; }
  _vsxFlushTypingTimer();
  if (_vsxRedoStack.length === 0) return;
  _vsxUndoStack.push(codeEl.value);
  if (_vsxUndoStack.length > UNDO_LIMIT) _vsxUndoStack.shift();
  _vsxApplyValue(_vsxRedoStack.pop());
}

codeEl.addEventListener('input', (e) => {
  if (_vsxApplyingHistory) return;
  if (_vsxSuppressNext) {
    _vsxSuppressNext = false;
    _vsxLastSnapshot = codeEl.value;
    return;
  }
  if (e.isTrusted) {
    // User typing: debounce so each keystroke isn't its own undo step.
    if (_vsxTypingTimer) clearTimeout(_vsxTypingTimer);
    _vsxTypingTimer = setTimeout(() => {
      _vsxTypingTimer = null;
      _vsxSnapshot();
    }, UNDO_DEBOUNCE_MS);
  } else {
    // Programmatic mutation that already dispatches input — snapshot now.
    _vsxFlushTypingTimer();
    _vsxSnapshot();
  }
});

// Most programmatic mutations (drag-to-connect, modal Apply, deleteNode/Edge,
// reset, palette drops, ...) assign codeEl.value directly and call
// scheduleRender() WITHOUT dispatching an input event, which means the input
// listener above never sees them. So scheduleRender also calls this, which
// queues a snapshot — deferred to a microtask so a burst of calls within one
// tick collapses to a single undo step, and skipped while typing debounce is
// in flight (the typing path will snapshot through that timer).
let _vsxSnapshotQueued = false;
export function snapshotSoon() {
  if (_vsxApplyingHistory || _vsxSuppressNext) return;
  if (_vsxSnapshotQueued) return;
  _vsxSnapshotQueued = true;
  queueMicrotask(() => {
    _vsxSnapshotQueued = false;
    if (_vsxApplyingHistory || _vsxSuppressNext || _vsxTypingTimer) return;
    _vsxSnapshot();
  });
}

if (_vsxUndoBtn) _vsxUndoBtn.addEventListener('click', vsxUndo);
if (_vsxRedoBtn) _vsxRedoBtn.addEventListener('click', vsxRedo);

document.addEventListener('keydown', (e) => {
  if (!modalBackdrop.hidden || renaming) return;
  const mod = e.metaKey || e.ctrlKey;
  if (!mod) return;
  const k = e.key.toLowerCase();
  if (k === 'z') {
    e.preventDefault();
    e.stopPropagation();
    if (e.shiftKey) vsxRedo(); else vsxUndo();
  } else if (k === 'y' && !e.shiftKey) {
    // Windows-style redo (Ctrl+Y).
    e.preventDefault();
    e.stopPropagation();
    vsxRedo();
  }
}, true);

// Bridge API: drop the history, so undo can't go back past the opened file.
export function clearUndo() {
  if (_vsxTypingTimer) { clearTimeout(_vsxTypingTimer); _vsxTypingTimer = null; }
  _vsxUndoStack = [];
  _vsxRedoStack = [];
  _vsxLastSnapshot = codeEl.value;
  _vsxUpdateUndoBtns();
}
export function suppressNextInput() { _vsxSuppressNext = true; }
