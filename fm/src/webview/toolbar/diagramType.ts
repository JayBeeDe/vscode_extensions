import { host } from '../editor/host';
import { render } from '../canvas/render';
import { fit } from '../canvas/viewport';
import { DIAGRAM_TYPES } from '../diagram/diagramTypes';
import { codeEl, typeSelect } from '../editor/dom';
import { $t } from '../i18n';
import { _vsxFlushTypingTimer, _vsxSnapshot } from './history';
import { renderPalette } from './palette';

// Diagram type switching
export let previousType = typeSelect.value;
export function loadType(typeKey) {
  const def = DIAGRAM_TYPES[typeKey];
  codeEl.value = def.starter;
  // graph-mode is set in render() from the actual SVG, not the dropdown.
  fit.hasFittedOnce = false;        // new template → frame it fresh
  renderPalette(typeKey);
  render();
}

// Map the first meaningful line of Mermaid source to a DIAGRAM_TYPES key.
// Skips YAML frontmatter, init directives, and comment lines.
export function detectTypeKey(code) {
  if (!code) return null;
  const lines = code.split('\n');
  let i = 0;
  if (/^\s*---\s*$/.test(lines[i] || '')) {
    i++;
    while (i < lines.length && !/^\s*---\s*$/.test(lines[i])) i++;
    i++;
  }
  while (i < lines.length) {
    const t = (lines[i] || '').trim();
    if (!t || t.startsWith('%%')) { i++; continue; }
    const head = t.split(/\s/)[0].toLowerCase();
    if (head === 'flowchart' || head === 'graph') return 'flowchart';
    if (head === 'sequencediagram') return 'sequence';
    if (head === 'classdiagram') return 'class';
    if (head === 'statediagram' || head === 'statediagram-v2') return 'state';
    if (head === 'erdiagram') return 'er';
    if (head === 'gantt') return 'gantt';
    if (head === 'pie') return 'pie';
    if (head === 'journey') return 'journey';
    if (head === 'mindmap') return 'mindmap';
    if (head === 'gitgraph') return 'gitgraph';
    if (head === 'timeline') return 'timeline';
    if (head === 'quadrantchart') return 'quadrant';
    return null;
  }
  return null;
}

// Sync the type dropdown + palette to the code currently in the textarea,
// without rewriting the code. Called by the host bridge after it applies
// the opened file's code.
export function syncTypeFromCode() {
  const key = detectTypeKey(codeEl.value);
  if (!key || !DIAGRAM_TYPES[key]) return;
  if (typeSelect.value !== key) typeSelect.value = key;
  previousType = key;
  renderPalette(key);
}

// Ask before an action that replaces the user's code. VS Code blocks confirm()
// in webviews, so the bridge provides host.confirm (a native dialog).
function confirmReplace(message, detail) {
  if (typeof host.confirm === 'function') {
    return host.confirm(message, detail, $t('replace.action'));
  }
  return Promise.resolve(confirm(message + '\n\n' + detail));
}

typeSelect.addEventListener('change', async () => {
  const next = typeSelect.value;
  const code = codeEl.value.trim();
  if (code && code !== DIAGRAM_TYPES[previousType].starter.trim()) {
    const label = typeSelect.selectedOptions[0].textContent;
    const ok = await confirmReplace(
      $t('replace.message', { type: label }),
      $t('replace.detail')
    );
    if (!ok) {
      typeSelect.value = previousType;
      return;
    }
  }
  _vsxFlushTypingTimer();
  previousType = next;
  loadType(next);
  _vsxSnapshot();
});
