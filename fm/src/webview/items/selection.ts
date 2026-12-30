import { host } from '../editor/host';
import { DRAG_THRESHOLD_PX } from '../canvas/edgeDragging';
import { parseSubgraphs } from '../diagram/subgraphs';
import { canvasWrap, outputEl } from '../editor/dom';
import { recentColors } from '../fields/colors';
import { describeItem, itemElement, itemFromElement, sameItem } from './items';

// Selection. When items are edited in VS Code's side bar, bridge.ts provides
// host.showItem and host.focusItem.

export let editInSideBar = false;
export let selected = null;
let selectionId = 0;        // sent with it, and back with its values
let formerSelection = null; // { id, key }: its last values may come after a click elsewhere
let shownItem = null;       // what the side bar shows of it, as JSON

const editLocationBtn = document.getElementById('edit-location-btn');
editLocationBtn.addEventListener('click', () => host.toggleEditLocation());

// Bridge API: follow the editLocation setting.
export function setEditLocation(location) {
  editInSideBar = location === 'sideBar';
  editLocationBtn.hidden = false;
  editLocationBtn.classList.toggle('active', editInSideBar);
  editLocationBtn.setAttribute('aria-pressed', String(editInSideBar));
  showSelection(false);
}

export function selectItem(key) {
  if (sameItem(key, selected)) return;
  formerSelection = { id: selectionId, key: selected };
  selected = key;
  selectionId++;
  showSelection(false);
}

// An item was changed, which may have given it another id: keep it selected, or
// the selected link that it is an end of.
export function followItem(key, now) {
  if (sameItem(selected, key)) {
    selected = now;
  } else if (selected && selected.type === 'edge' && key.type !== 'edge') {
    for (const end of ['source', 'target']) if (selected[end] === key.id) selected[end] = now.id;
  }
}

// Outline the selected item and, if it is edited there, show it in the side
// bar when that changes anything. `own` when the change comes from the side bar's own fields.
export function showSelection(own) {
  outputEl.querySelectorAll('.item-selected').forEach(el => el.classList.remove('item-selected'));
  const el = selected && itemElement(selected);
  if (el) el.classList.add('item-selected');
  if (!selected || !editInSideBar) {
    if (shownItem !== null) host.showItem(null);
    shownItem = null;
    return;
  }
  const { title, fields, deleteLabel } = describeItem(selected);
  const item = { id: selectionId, title, fields, deleteLabel };
  const text = JSON.stringify(item);
  if (text === shownItem) return;
  shownItem = text;
  host.showItem({ ...item, own, recentColors });
}

// After a render: the selected item may have changed, or be gone.
export function refreshSelection() {
  if (!selected) return;
  if (itemElement(selected)) showSelection(false);
  else selectItem(null);
}

// Bridge API: the values of the side bar's fields, or a click on its Delete.
export function applyItem(id, values) {
  const current = id === selectionId;
  const key = current ? selected : formerSelection && formerSelection.id === id && formerSelection.key;
  if (!key || (key.type === 'subgraph' && !parseSubgraphs().some(s => s.id === key.id))) return;
  const now = describeItem(key).apply(values);
  followItem(key, now);
  if (!current) formerSelection.key = now;
  showSelection(current);
}
export function deleteItem(id) {
  if (id !== selectionId || !selected) return;
  const { remove } = describeItem(selected);
  if (!remove) return;
  remove();
  selectItem(null);
}

// A click selects, unless it ends a drag (pan, connection between two nodes).
let pressedAt = [0, 0];
canvasWrap.addEventListener('mousedown', (e) => { pressedAt = [e.clientX, e.clientY]; }, true);
canvasWrap.addEventListener('click', (e) => {
  if ((e.target as Element).closest('.mv-node-overlay, .syntax-error')) return;
  if (Math.hypot(e.clientX - pressedAt[0], e.clientY - pressedAt[1]) > DRAG_THRESHOLD_PX) return;
  window.focus();   // for F2, and so that the side bar applies a text being typed
  const svg = outputEl.querySelector('svg');
  selectItem(svg && svg.contains(e.target as Node) ? itemFromElement(e.target) : null);
});
