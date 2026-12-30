import { $t } from '../i18n';
import { host } from '../editor/host';
import { closeColorPopup, colorPopup, openColorPopup } from './colorPopup';
import { colorPalette, normalizeHex, recentColors } from './colors';

// The fields of an item, in the edit window of the diagram page and in VS Code's side
// bar. They send "item-submit" on Cmd/Ctrl+Enter, and "item-change" for a change that
// has no "change" event of its own.

// In the side bar, changes apply as they are made.
let fieldsApplyLive = false;
export function applyFieldsLive() { fieldsApplyLive = true; }

function fieldText(labelText, value) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-field';
  const lab = document.createElement('label');
  lab.textContent = labelText;
  wrap.appendChild(lab);
  // Textarea so the user can press Enter to add line breaks. Submit on
  // Cmd/Ctrl+Enter (plain Enter inserts a newline). The textarea auto-
  // grows up to its CSS max-height; past that, it scrolls.
  const inp = document.createElement('textarea');
  inp.rows = 1;
  inp.value = value || '';
  const autoSize = () => {
    inp.style.height = 'auto';
    inp.style.height = Math.min(inp.scrollHeight + 2, 160) + 'px';
  };
  inp.addEventListener('input', autoSize);
  setTimeout(autoSize, 0);
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      inp.dispatchEvent(new Event('item-submit', { bubbles: true }));
    }
  });
  wrap.appendChild(inp);
  return { wrap, get: () => inp.value, focus: () => { inp.focus(); inp.select(); } };
}

function fieldSelect(labelText, options, current) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-field';
  const lab = document.createElement('label');
  lab.textContent = labelText;
  wrap.appendChild(lab);
  const sel = document.createElement('select');
  options.forEach(([val, txt]) => {
    const o = document.createElement('option');
    o.value = val; o.textContent = txt;
    if (val === current) o.selected = true;
    sel.appendChild(o);
  });
  wrap.appendChild(sel);
  return { wrap, get: () => sel.value, focus: () => sel.focus() };
}

function fieldColor(labelText, current) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-field';
  const lab = document.createElement('label');
  lab.textContent = labelText;
  wrap.appendChild(lab);

  const row = document.createElement('div');
  row.className = 'color-row';
  const inp = document.createElement('button');
  inp.type = 'button';
  inp.className = 'color-input';
  inp.title = $t('colors.pick');
  inp.setAttribute('aria-label', labelText);
  inp.setAttribute('aria-haspopup', 'dialog');
  inp.setAttribute('aria-expanded', 'false');
  const initialNorm = normalizeHex(current);
  inp.value = initialNorm || '#cfe3ff';
  let useColor = !!initialNorm;
  const none = document.createElement('span');
  none.className = 'swatch-none';
  none.addEventListener('click', () => {
    if (fieldsApplyLive) return;
    useColor = !useColor;
    syncActiveSwatch();
  });
  function pick(hex) {
    inp.value = hex;
    useColor = true;
    syncActiveSwatch();
    wrap.dispatchEvent(new Event('item-change', { bubbles: true }));
  }
  inp.addEventListener('click', () => {
    if (colorPopup && colorPopup.button === inp) { closeColorPopup(); return; }
    openColorPopup(inp, pick);
  });
  row.appendChild(inp);
  row.appendChild(none);
  wrap.appendChild(row);

  // Shows the current color on the picker button, and re-applies the .active
  // class to whichever swatch matches it (so the user sees the selected one).
  function syncActiveSwatch() {
    inp.style.background = inp.value;
    if (fieldsApplyLive) {
      inp.classList.toggle('unset', !useColor);
      none.textContent = useColor ? inp.value : $t('colors.default');
    } else {
      none.textContent = useColor ? `✓ ${$t('colors.apply')}` : `○ ${$t('colors.keep')}`;
    }
    const val = useColor ? normalizeHex(inp.value) : null;
    wrap.querySelectorAll<HTMLElement>('.color-swatch').forEach(el => {
      el.classList.toggle('active', val !== null && el.dataset.hex === val);
    });
  }

  function addPaletteSection(parent, title, colors, emptyMessage) {
    const h = document.createElement('div');
    h.className = 'color-palette-label';
    h.textContent = title;
    parent.appendChild(h);
    if (!colors.length) {
      const e = document.createElement('div');
      e.className = 'color-palette-empty';
      e.textContent = emptyMessage;
      parent.appendChild(e);
      return h;
    }
    const grid = document.createElement('div');
    grid.className = 'color-palette';
    colors.forEach(hex => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'color-swatch';
      sw.style.background = hex;
      sw.dataset.hex = hex;
      sw.title = hex;
      sw.addEventListener('click', () => pick(hex));
      grid.appendChild(sw);
    });
    parent.appendChild(grid);
    return h;
  }

  const section: any = document.createElement('div');
  section.className = 'palette-section';
  section.refresh = () => {
    section.innerHTML = '';
    if (!colorPalette.length) return;
    const h = addPaletteSection(section, $t('colors.palette'), colorPalette, '');
    // Only VS Code has a setting to open.
    if (host.editPalette) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'icon-btn';
      btn.title = $t('colors.editPalette');
      btn.setAttribute('aria-label', btn.title);
      btn.innerHTML = '<svg width="12" height="12" viewBox="64 64 896 896" fill="currentColor" aria-hidden="true"><path d="M257.7 752c2 0 4-.2 6-.5L431.9 722c2-.4 3.9-1.3 5.3-2.8l423.9-423.9a9.96 9.96 0 000-14.1L694.9 114.9c-1.9-1.9-4.4-2.9-7.1-2.9s-5.2 1-7.1 2.9L256.8 538.8c-1.5 1.5-2.4 3.3-2.8 5.3l-29.5 168.2a33.5 33.5 0 009.4 29.8c6.6 6.4 14.9 9.9 23.8 9.9zm67.4-174.4L687.8 215l73.3 73.3-362.7 362.6-88.9 15.7 15.6-89zM880 836H144c-17.7 0-32 14.3-32 32v36c0 4.4 3.6 8 8 8h784c4.4 0 8-3.6 8-8v-36c0-17.7-14.3-32-32-32z"/></svg>';
      btn.addEventListener('click', () => host.editPalette());
      h.appendChild(btn);
    }
    syncActiveSwatch();
  };
  wrap.appendChild(section);
  section.refresh();
  addPaletteSection(wrap, $t('colors.recent'), recentColors,
    $t('colors.noRecent'));
  syncActiveSwatch();

  return {
    wrap,
    isColor: true,
    get: () => (useColor ? inp.value : ''),
  };
}

// A dynamic add/remove/edit list of "member" rows. `columns` describes each
// editable cell: { key, kind:'text'|'select', placeholder, options, cls }.
// `rows` is the initial array of objects. get() returns the current array.
function fieldList(labelText, columns, rows, addLabel) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-field';
  const lab = document.createElement('label');
  lab.textContent = labelText;
  wrap.appendChild(lab);
  const list = document.createElement('div');
  list.className = 'flist';
  wrap.appendChild(list);

  const model = [];   // array of { data, rowEl }

  function makeRow(data) {
    const rowEl = document.createElement('div');
    rowEl.className = 'flist-row';
    const cells = {};
    columns.forEach(col => {
      let inp;
      if (col.kind === 'select') {
        inp = document.createElement('select');
        (col.options || []).forEach(([v, t]) => {
          const o = document.createElement('option');
          o.value = v; o.textContent = t;
          if (v === (data[col.key] ?? '')) o.selected = true;
          inp.appendChild(o);
        });
      } else {
        inp = document.createElement('input');
        inp.type = 'text';
        inp.placeholder = col.placeholder || '';
        inp.value = data[col.key] ?? '';
      }
      inp.className = col.cls || '';
      cells[col.key] = inp;
      rowEl.appendChild(inp);
    });
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'flist-del';
    del.textContent = '×';
    del.title = $t('fields.remove');
    del.addEventListener('click', () => {
      const i = model.findIndex(m => m.rowEl === rowEl);
      if (i !== -1) { model.splice(i, 1); rowEl.remove(); }
      wrap.dispatchEvent(new Event('item-change', { bubbles: true }));
    });
    rowEl.appendChild(del);
    return { rowEl, cells };
  }

  function addRow(data) {
    const { rowEl, cells } = makeRow(data || {});
    model.push({ rowEl, cells });
    list.appendChild(rowEl);
  }

  (rows || []).forEach(r => addRow(r));

  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'flist-add';
  add.textContent = addLabel;
  add.addEventListener('click', () => addRow({}));
  wrap.appendChild(add);

  return {
    wrap,
    get: () => model.map(m => {
      const o = {};
      columns.forEach(col => { o[col.key] = (m.cells[col.key].value || '').trim(); });
      return o;
    }),
  };
}

const FIELD_KINDS = { text: fieldText, select: fieldSelect, color: fieldColor, list: fieldList };

// Fill `container` with the fields of an item, as described by describeItem().
// get() returns their values by field name.
export function buildItemFields(container, fields) {
  closeColorPopup();
  container.innerHTML = '';
  const built = fields.map(f => FIELD_KINDS[f.kind](...f.args));
  built.forEach((f, i) => {
    const pair = f.isColor && built[i + 1] && built[i + 1].isColor;
    if (pair) {
      const columns = document.createElement('div');
      columns.className = 'color-columns';
      container.appendChild(columns);
    }
    const second = f.isColor && i > 0 && built[i - 1].isColor;
    (pair || second ? container.lastElementChild : container).appendChild(f.wrap);
  });
  return {
    get: () => Object.fromEntries(fields.map((f, i) => [f.name, built[i].get()])),
    focus: () => built[0].focus(),
  };
}
