import { appendCode, snippetForDrop } from '../diagram/code';
import { DIAGRAM_TYPES, PALETTE_ICONS } from '../diagram/diagramTypes';
import { paletteEl } from '../editor/dom';
import { $t } from '../i18n';

// Connector palette items aren't draggable snippets — they're a toggle.
// Arming one switches drag-to-connect to use that connector's syntax when
// the user drags from one node to another.
export let armedConnector = null;
function armConnector(item, itemEl) {
  const wasArmed = armedConnector && armedConnector.el === itemEl;
  // Clear any existing armed state first.
  paletteEl.querySelectorAll('.palette-item.connector.armed')
    .forEach(el => el.classList.remove('armed'));
  if (wasArmed) {
    armedConnector = null;
    return;
  }
  itemEl.classList.add('armed');
  armedConnector = { item, el: itemEl };
}

export function renderPalette(typeKey) {
  const def = DIAGRAM_TYPES[typeKey];
  paletteEl.innerHTML = '';
  armedConnector = null;

  def.groups.forEach((group, gi) => {
    const groupEl = document.createElement('div');
    groupEl.className = 'palette-group';

    groupEl.setAttribute('role', 'group');
    groupEl.setAttribute('aria-label', $t(group.title));

    group.items.forEach((item, ii) => {
      const itemEl = document.createElement('div');
      const isConnector = !!item.connector;
      itemEl.className = isConnector ? 'palette-item connector' : 'palette-item';
      itemEl.draggable = !isConnector;
      itemEl.dataset.gi = String(gi);
      itemEl.dataset.ii = String(ii);
      itemEl.title = $t(item.label) + '\n' +
        $t(isConnector ? 'palette.connectHint' : 'palette.addHint');
      itemEl.setAttribute('role', 'button');
      itemEl.setAttribute('aria-label', $t(item.label));
      itemEl.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + PALETTE_ICONS[item.svg] + '</svg>';

      if (isConnector) {
        itemEl.addEventListener('click', () => armConnector(item, itemEl));
      } else {
        itemEl.addEventListener('dragstart', (e) => {
          // Carry indices through the drag — we look up the item again on drop.
          e.dataTransfer.setData('application/x-mermaid-palette', JSON.stringify({ type: typeKey, gi, ii }));
          e.dataTransfer.effectAllowed = 'copy';
          itemEl.classList.add('dragging');
        });
        itemEl.addEventListener('dragend', () => itemEl.classList.remove('dragging'));
        itemEl.addEventListener('click', () => {
          const snippet = snippetForDrop(item, null);
          appendCode(snippet);
        });
      }

      groupEl.appendChild(itemEl);
    });

    paletteEl.appendChild(groupEl);
  });
}
