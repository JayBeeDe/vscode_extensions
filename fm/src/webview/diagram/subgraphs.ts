import { scheduleRender } from '../canvas/render';
import { quoteLabel, renameTokenEverywhere, sanitizeId, uniqueElementId } from './nodes';
import { codeEl, outputEl } from '../editor/dom';

// Parse all `subgraph ... end` blocks (with nesting) from the current code.
// Returns [{ id, title, headerLine, endLine, indent }] — line indices into the
// codeEl.value split by '\n'.
export function parseSubgraphs() {
  const lines = codeEl.value.split('\n');
  const stack = [];
  const result = [];
  lines.forEach((line, i) => {
    const sg = line.match(/^(\s*)subgraph\s+(.+?)\s*$/);
    if (sg) {
      const indent = sg[1];
      let rest = sg[2].trim();
      let id = rest, title = rest;
      // subgraph id["Title"] / id[Title] / id(Title)
      const bracket = rest.match(/^([^\s\[\(\{"]+)\s*[\[\(\{]+\s*"?(.*?)"?\s*[\]\)\}]+\s*$/);
      if (bracket) { id = bracket[1]; title = bracket[2]; }
      else {
        // subgraph "Quoted title"
        const q = rest.match(/^"(.*)"$/);
        if (q) { id = q[1]; title = q[1]; }
      }
      stack.push({ id, title, headerLine: i, indent });
    } else if (/^\s*end\s*$/.test(line) && stack.length) {
      const open = stack.pop();
      open.endLine = i;
      result.push(open);
    }
  });
  return result;
}

// Find the enclosing Mermaid cluster (subgraph) for a screen point by testing
// cluster bounding boxes. This is more robust than DOM walking because Mermaid
// does NOT nest node elements inside the cluster element — so a point over a
// child node would otherwise miss its containing subgraph. Returns the
// innermost (smallest) cluster whose box contains the point.
export function clusterAtPoint(x, y) {
  const svg = outputEl.querySelector('svg');
  if (!svg) return null;
  const clusters = Array.from(svg.querySelectorAll('g.cluster, g[id^="subGraph"], g.subgraph'));
  let best = null, bestArea = Infinity;
  for (const c of clusters) {
    const r = c.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
      const area = r.width * r.height;
      if (area < bestArea) { best = c; bestArea = area; }
    }
  }
  if (!best) return null;
  const labelEl = best.querySelector('.cluster-label, .nodeLabel, text');
  const id = (best.id || '').replace(/^flowchart-/, '').trim();
  return { el: best, id, title: labelEl ? labelEl.textContent.trim() : null };
}

// Walk up from a rendered element to find the enclosing Mermaid cluster
// (subgraph) and read its id / title.
export function clusterInfoFromElement(el) {
  let node = el;
  while (node && node !== outputEl) {
    if (node.classList && node.classList.contains('cluster')) {
      const labelEl = node.querySelector('.cluster-label, .nodeLabel, text');
      const title = labelEl ? labelEl.textContent.trim() : null;
      let id = (node.id || '').trim();
      // Mermaid sometimes prefixes cluster ids; strip common prefixes.
      id = id.replace(/^flowchart-/, '');
      return { el: node, id, title };
    }
    node = node.parentElement;
  }
  return null;
}

// Find the parsed subgraph that matches a rendered cluster.
export function matchSubgraph(clusterInfo) {
  if (!clusterInfo) return null;
  const subs = parseSubgraphs();
  const cid = clusterInfo.id, ct = clusterInfo.title;
  return subs.find(s =>
    (cid && (s.id === cid || s.title === cid)) ||
    (ct && (s.title === ct || s.id === ct))
  ) || null;
}

// Rename a subgraph: derive a sanitized id from the new title, repoint every
// reference (edges that point at the subgraph), and rewrite the header line.
export function renameSubgraph(sg, newTitle) {
  const title = String(newTitle).trim();
  if (!title || !Number.isInteger(sg.headerLine)) return;
  const newId = uniqueElementId(sanitizeId(title), sg.id);

  // Repoint references first (line count is unchanged, so headerLine stays valid).
  renameTokenEverywhere(sg.id, newId);

  const lines = codeEl.value.split('\n');
  lines[sg.headerLine] = `${sg.indent}subgraph ${newId}[${quoteLabel(title)}]`;
  codeEl.value = lines.join('\n');
  scheduleRender();
}
