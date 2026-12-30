import { scheduleRender } from '../canvas/render';
import { canvasWrap, codeEl, typeSelect } from '../editor/dom';
import { detectTypeKey } from '../toolbar/diagramType';

// Code helpers: ID generation + smart append
function existingNodeIds() {
  // Extract single-letter / alphanum node IDs from flowchart code.
  const code = codeEl.value;
  const re = /(?:^|\s)([A-Za-z][A-Za-z0-9_]*)(?:\[|\{|\(|-->|---|==>|-\.->)/g;
  const ids = new Set();
  let m;
  while ((m = re.exec(code)) !== null) ids.add(m[1]);
  return ids;
}

function nextNodeId() {
  const used = existingNodeIds();
  // Try A..Z, then AA..ZZ
  for (let c = 65; c <= 90; c++) {
    const id = String.fromCharCode(c);
    if (!used.has(id)) return id;
  }
  for (let i = 0; i < 26; i++) {
    for (let j = 0; j < 26; j++) {
      const id = String.fromCharCode(65 + i) + String.fromCharCode(65 + j);
      if (!used.has(id)) return id;
    }
  }
  return 'N' + Math.random().toString(36).slice(2, 5).toUpperCase();
}

// Next free subgraph id of the form SG1, SG2, ... (scans existing ids).
function nextSubgraphId() {
  const code = codeEl.value;
  const used = new Set();
  const re = /^\s*subgraph\s+([^\s\[\(\{"]+)/gm;
  let m;
  while ((m = re.exec(code)) !== null) used.add(m[1]);
  let n = 1;
  while (used.has('SG' + n)) n++;
  return 'SG' + n;
}

// Next free placeholder node id of the form n1, n2, ... across all node decls.
function nextPlaceholderId() {
  const code = codeEl.value;
  const used = new Set();
  const re = /\bn(\d+)\b/g;
  let m, max = 0;
  while ((m = re.exec(code)) !== null) {
    used.add('n' + m[1]);
    max = Math.max(max, parseInt(m[1], 10));
  }
  let n = 1;
  while (used.has('n' + n)) n++;
  return 'n' + n;
}

function flashCanvas() {
  canvasWrap.style.transition = 'background-color 0.6s';
  canvasWrap.style.backgroundColor = 'color-mix(in srgb, var(--ui-accent) 18%, transparent)';
  setTimeout(() => { canvasWrap.style.backgroundColor = ''; }, 350);
}

// Append text to the end of the code, or insert it just before the matching
// subgraph's `end` if a cluster was the drop target.
export function appendCode(text, subgraph?) {
  if (subgraph && Number.isInteger(subgraph.endLine)) {
    const lines = codeEl.value.split('\n');
    const innerIndent = subgraph.indent + '    ';
    const block = text.split('\n').map(l => innerIndent + l);
    lines.splice(subgraph.endLine, 0, ...block);
    codeEl.value = lines.join('\n');
  } else {
    const cur = codeEl.value.replace(/\s+$/, '');
    const indented = text.split('\n').map(l => '    ' + l).join('\n');
    codeEl.value = cur + '\n' + indented + '\n';
  }
  scheduleRender();
  flashCanvas();
}

// Drop logic: produce a Mermaid snippet from a palette item + drop context
export function snippetForDrop(item, targetNodeId) {
  const type = typeSelect.value;

  if (type === 'flowchart' && item.kind === 'node') {
    const id = nextNodeId();
    const [open, close] = item.shape;
    const label = item.text;
    const nodeDecl = `${id}${open}${label}${close}`;
    if (targetNodeId && targetNodeId !== id) {
      // Connect from the hovered node into the new one.
      return `${targetNodeId} --> ${nodeDecl}`;
    }
    return nodeDecl;
  }

  // Subgraph block: mint a unique container id and placeholder node id, and
  // suffix the visible names so repeated drops don't collide or merge.
  if (type === 'flowchart' && item.kind === 'block' && item.label === 'palette.items.subgraph') {
    const sgId = nextSubgraphId();             // SG1, SG2, ...
    const n = sgId.replace(/^SG/, '');         // numeric suffix
    const nodeId = nextPlaceholderId();        // n1, n2, ...
    return `subgraph ${sgId}[Group ${n}]\n    ${nodeId}[Item ${n}]\nend`;
  }

  return item.snippet;
}

// Rewrite an edge's arrow: direction + line style, preserving its label.
// Which Mermaid family the current code is, for family-specific edge editing.
export function diagramFamily() {
  // Read after a title block or comments, if any.
  const key = detectTypeKey(codeEl.value);
  if (['class', 'state', 'er', 'flowchart', 'sequence', 'mindmap'].includes(key)) return key;
  const t = (codeEl.value.trim().split(/\s|\n/)[0] || '').toLowerCase();
  if (t.startsWith('classdiagram')) return 'class';
  if (t.startsWith('statediagram')) return 'state';
  if (t.startsWith('erdiagram')) return 'er';
  if (t.startsWith('flowchart') || t === 'graph') return 'flowchart';
  return 'other';
}
