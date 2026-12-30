import { closeAllStrips } from '../canvas/shapePicker';
import { zoomScale } from '../canvas/viewport';
import { outputEl } from '../editor/dom';
import { closeItemMenu } from './itemMenu';
import { describeItem, itemElement, itemFromElement, sameItem } from './items';
import { modalBackdrop } from './modal';
import { followItem, selected, showSelection } from './selection';

// ---- Renaming in place, with F2 or the right-click menu

export let renaming = null;   // { key, input, before }

// The field that holds what is written on an item, if any: a class relation has none.
export function nameField(item) {
  return item.fields.find(f => f.name === 'name' || f.name === 'label');
}

// The drawn name of an item, or where a link without a label would have it.
function nameRect(key) {
  const el = itemElement(key);
  if (!el) return null;
  let label;
  if (key.type === 'edge') {
    label = Array.from(outputEl.querySelectorAll('g.edgeLabel, g.relationshipLabel')).find(l =>
      l.textContent.trim() && sameItem(itemFromElement(l), key));
    if (!label) {
      const p = (el as SVGPathElement).getPointAtLength((el as SVGPathElement).getTotalLength() / 2).matrixTransform((el as SVGPathElement).getScreenCTM());
      return new DOMRect(p.x, p.y, 0, 0);
    }
  } else {
    label = el.querySelector('.cluster-label, .label-group .nodeLabel, .name .nodeLabel') ||
      el.querySelector('.nodeLabel, text') || el;
  }
  return label.getBoundingClientRect();
}

export function startRename(key) {
  finishRename(true);
  closeAllStrips();
  const field = nameField(describeItem(key));
  const rect = field && nameRect(key);
  if (!rect) return;
  const before = field.args[1];
  const input = document.createElement('textarea');
  input.className = 'item-rename';
  input.rows = 1;
  input.spellcheck = false;
  input.setAttribute('aria-label', field.args[0]);
  input.style.fontSize = Math.min(28, Math.max(12, 16 * zoomScale)) + 'px';
  input.value = before;
  document.body.appendChild(input);
  renaming = { key, input, before };

  // Centered on the name and as large as its text, inside the window.
  const place = () => {
    const inside = (at, size, room) => Math.max(8, Math.min(at, room - size - 8)) + 'px';
    input.style.whiteSpace = 'pre';
    input.style.width = input.style.height = '0';
    const w = Math.min(innerWidth - 16, Math.max(80, rect.width + 14, input.scrollWidth + 16));
    input.style.whiteSpace = '';
    input.style.width = w + 'px';
    const h = Math.min(innerHeight - 16, input.scrollHeight + 2);
    input.style.height = h + 'px';
    input.style.left = inside(rect.left + rect.width / 2 - w / 2, w, innerWidth);
    input.style.top = inside(rect.top + rect.height / 2 - h / 2, h, innerHeight);
  };
  place();
  input.addEventListener('input', place);
  input.addEventListener('blur', () => finishRename(true));
  input.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) return;
    e.stopPropagation();   // not the shortcuts of the canvas
    if (e.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); finishRename(true); }
    else if (e.key === 'Escape') { e.preventDefault(); finishRename(false); }
  });
  input.focus();
  input.select();
}

export function finishRename(apply) {
  if (!renaming) return;
  const { key, input, before } = renaming;
  renaming = null;   // first: removing the field sends "blur"
  const text = input.value.trim();
  input.remove();
  if (!apply || text === before.trim()) return;
  const item = describeItem(key);
  // The other fields as they are; an empty color is left unchanged.
  const current = { text: 1, select: 2, list: 2 };
  const values = Object.fromEntries(item.fields.map(f =>
    [f.name, f.kind === 'color' ? '' : f.args[current[f.kind]]]));
  values[nameField(item).name] = text;
  followItem(key, item.apply(values));
  showSelection(false);
}

document.addEventListener('mousedown', (e) => {
  if (renaming && e.target !== renaming.input) finishRename(true);
}, true);
document.addEventListener('wheel', (e) => {
  if (renaming && e.target !== renaming.input) finishRename(true);
}, { capture: true, passive: true });
window.addEventListener('resize', () => finishRename(true));
document.addEventListener('keydown', (e) => {
  if (e.key !== 'F2' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  if (!selected || renaming || !modalBackdrop.hidden) return;
  e.preventDefault();
  e.stopPropagation();
  closeItemMenu();
  startRename(selected);
});
