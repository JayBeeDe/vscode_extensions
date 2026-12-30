import { host } from '../editor/host';
import {
  CONNECTED_SHAPES, addConnectedNodeOfShape, closeAllStrips, nodeOverlays,
} from '../canvas/shapePicker';
import { canvasWrap, outputEl } from '../editor/dom';
import { $t } from '../i18n';
import { describeItem, itemFromElement } from './items';
import { openModal } from './modal';
import { finishRename, nameField, startRename } from './rename';
import { editInSideBar, selectItem } from './selection';

export function attachItemEditing() {
  closeItemMenu();   // its item was just replaced
  finishRename(false);
  const svg = outputEl.querySelector('svg');
  if (!svg) return;
  svg.addEventListener('dblclick', (e) => {
    e.preventDefault();
    openItemEditor(e.target);
  });
  svg.addEventListener('contextmenu', openItemMenu);
}

// No Cut / Copy / Paste menu of VS Code on the canvas, where it does nothing.
canvasWrap.addEventListener('contextmenu', (e) => e.preventDefault());

// The right-click menu of a node, an edge or a subgraph.
export let itemMenu = null;
export function closeItemMenu() {
  if (itemMenu) itemMenu.remove();
  itemMenu = null;
}

function openItemMenu(e) {
  closeItemMenu();
  closeAllStrips();
  // The menu takes the place of the "+" button and shape picker.
  nodeOverlays.forEach(d => {
    d.plusBtn.classList.remove('mv-active');
    d.strip.classList.remove('mv-active');
  });
  const target = e.target;
  const key = itemFromElement(target);
  const items = [];
  if (key) {
    const type = key.type as 'edge' | 'node' | 'subgraph';
    items.push([$t(`menu.edit.${type}`), () => openItemEditor(target), false, $t('menu.doubleClick')]);
    if (nameField(describeItem(key))) items.push([$t('menu.rename'), () => startRename(key), false, 'F2']);
  }
  if (key && key.type === 'node' && nodeOverlays.some(d => d.nodeId === key.id)) {
    CONNECTED_SHAPES.forEach((c, i) => items.push([
      $t(`menu.add.${c.kind}`), () => addConnectedNodeOfShape(key.id, c.shape), i === 0,
    ]));
  }
  if (!items.length) return;

  const menu = document.createElement('ul');
  menu.className = 'item-menu';
  menu.setAttribute('role', 'menu');
  menu.tabIndex = -1;
  items.forEach(([label, run, startsGroup, gesture]) => {
    const li = document.createElement('li');
    li.classList.toggle('group', !!startsGroup);
    li.setAttribute('role', 'menuitem');
    li.tabIndex = -1;
    li.textContent = label;
    if (gesture) {
      if (gesture === 'F2') li.setAttribute('aria-keyshortcuts', gesture);
      const hint = document.createElement('span');
      hint.className = 'key';
      hint.setAttribute('aria-hidden', 'true');
      hint.textContent = gesture;
      li.appendChild(hint);
    }
    li.addEventListener('click', () => {
      closeItemMenu();
      run();
    });
    menu.appendChild(li);
  });
  menu.addEventListener('contextmenu', (ev) => ev.preventDefault());
  menu.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey) return;
    ev.preventDefault();
    ev.stopPropagation();   // Delete would remove the item under the cursor
    const all = [...menu.children] as HTMLElement[], at = all.indexOf(document.activeElement as HTMLElement);
    if (ev.key === 'ArrowDown') all[(at + 1) % all.length].focus();
    else if (ev.key === 'ArrowUp') all[(at > 0 ? at : all.length) - 1].focus();
    else if (ev.key === 'Enter' || ev.key === ' ') { if (at >= 0) all[at].click(); }
    else if (ev.key === 'Escape' || ev.key === 'Tab') closeItemMenu();
    else {
      const item = all.find(li => li.getAttribute('aria-keyshortcuts') === ev.key);
      if (item) item.click();
    }
  });
  document.body.appendChild(menu);
  itemMenu = menu;
  // Beside the cursor, always inside the window.
  const place = (at, size, room) => Math.max(8, Math.min(at, room - size - 8)) + 'px';
  menu.style.left = place(e.clientX + 10, menu.offsetWidth, innerWidth);
  menu.style.top = place(e.clientY + 15, menu.offsetHeight, innerHeight);
  menu.focus();   // for the arrow keys
}
document.addEventListener('mousedown', (e) => {
  if (itemMenu && !itemMenu.contains(e.target)) closeItemMenu();
}, true);
document.addEventListener('wheel', closeItemMenu, { capture: true, passive: true });
window.addEventListener('resize', closeItemMenu);
window.addEventListener('blur', closeItemMenu);

// Edit the edge, node or subgraph that holds this element: in the dialog, or in
// VS Code's side bar.
function openItemEditor(target) {
  const key = itemFromElement(target);
  if (!key) return;
  if (editInSideBar) {
    selectItem(key);
    host.focusItem();
  } else {
    openModal(key);
  }
}
