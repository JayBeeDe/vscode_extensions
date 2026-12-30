// The "Mermaid Editor" section of VS Code's side bar. It has the same fields as the
// edit window of the diagram page, and sends each change to that page, which applies
// it to the code.
import { host } from '../editor/host';
import { closeColorPopup } from '../fields/colorPopup';
import { setColorPalette, setRecentColors } from '../fields/colors';
import { applyFieldsLive, buildItemFields } from '../fields/fields';
import { vscode } from '../vscodeApi';

const itemEl = document.getElementById('item');
const titleEl = document.getElementById('item-title');
const fieldsEl = document.getElementById('item-fields');
const actionsEl = document.getElementById('item-actions');
const deleteEl = document.getElementById('item-delete');

let shown = null;    // { editorId, id } of the item shown
let form = null;
let sent = '';       // the values the diagram has
let timer: any = 0;
let pressed = false; // a color being dragged is applied once released
applyFieldsLive();
host.editPalette = () => vscode.postMessage({ type: 'editPalette' });

const values = () => JSON.stringify(form.get());

function apply() {
  clearTimeout(timer);
  timer = 0;
  if (!form || values() === sent) return;
  sent = values();
  vscode.postMessage({ type: 'apply', ...shown, values: form.get() });
}
function applySoon() {
  clearTimeout(timer);
  timer = setTimeout(() => (pressed ? applySoon() : apply()), 250);
}

function show({ editorId, item, palette }) {
  const same = !!(item && shown && shown.editorId === editorId && shown.id === item.id);
  if (item) setRecentColors(item.recentColors);
  // The result of a change made here, or a change made elsewhere while typing:
  // the fields already hold what the diagram has, or is about to get.
  if (same && (item.own || values() !== sent)) {
    titleEl.textContent = item.title;
    setColorPalette(palette);
    return;
  }
  apply();
  const focusable = () => Array.from<HTMLElement>(fieldsEl.querySelectorAll('textarea, input, select, button'));
  const focusedAt = same ? focusable().indexOf(document.activeElement as HTMLElement) : -1;
  form = null;
  shown = null;
  itemEl.hidden = !item;
  if (!item) {
    closeColorPopup();
    fieldsEl.innerHTML = '';
    return;
  }
  setColorPalette(palette);
  titleEl.textContent = item.title;
  form = buildItemFields(fieldsEl, item.fields);
  shown = { editorId, id: item.id };
  sent = values();
  actionsEl.hidden = !item.deleteLabel;
  deleteEl.textContent = item.deleteLabel || '';
  if (focusedAt !== -1 && focusable()[focusedAt]) focusable()[focusedAt].focus();
  else if (!same) window.scrollTo(0, 0);
}

// A row of members is applied once left, so that it is not when half typed.
const rowOf = (el) => el.closest('.flist-row');
fieldsEl.addEventListener('change', (e) => {
  const row = rowOf(e.target);
  if (!row) apply();
  else if ((e.target as Element).tagName === 'SELECT' &&
    Array.from<HTMLInputElement>(row.querySelectorAll('input')).every((i) => i.value.trim())) apply();
});
fieldsEl.addEventListener('focusout', (e) => {
  const row = rowOf(e.target);
  if (row && !row.contains(e.relatedTarget)) apply();
});
fieldsEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.target as Element).tagName === 'INPUT') apply();
});
fieldsEl.addEventListener('item-submit', apply);
fieldsEl.addEventListener('item-change', applySoon);
window.addEventListener('blur', apply);
document.addEventListener('pointerdown', () => { pressed = true; }, true);
for (const type of ['pointerup', 'pointercancel']) {
  document.addEventListener(type, () => { pressed = false; }, true);
}

deleteEl.addEventListener('click', () => {
  clearTimeout(timer);
  if (shown) vscode.postMessage({ type: 'delete', ...shown });
});
// Cmd/Ctrl+S saves the diagram, with the text being typed.
window.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 's') return;
  e.preventDefault();
  e.stopPropagation();
  apply();
  if (shown) vscode.postMessage({ type: 'save', ...shown });
}, true);

// F2 renames, as on the diagram: here, in the field of the name.
window.addEventListener('keydown', (e) => {
  if (e.key !== 'F2' || !form || !fieldsEl.firstElementChild.querySelector('textarea')) return;
  e.preventDefault();
  e.stopPropagation();
  form.focus();
}, true);

window.addEventListener('message', (e) => {
  const msg = e.data || {};
  if (msg.type === 'item') show(msg);
  else if (msg.type === 'focus' && form) form.focus();
});
vscode.postMessage({ type: 'ready' });
