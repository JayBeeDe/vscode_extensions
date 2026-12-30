import { highlightTarget, isGraphDiagram, nodeIdFromElement } from './elements';
import { appendCode, snippetForDrop } from '../diagram/code';
import { DIAGRAM_TYPES } from '../diagram/diagramTypes';
import { clusterAtPoint, matchSubgraph, parseSubgraphs } from '../diagram/subgraphs';
import { canvasWrap } from '../editor/dom';

// Canvas drop handlers
canvasWrap.addEventListener('dragover', (e) => {
  if (!e.dataTransfer.types.includes('application/x-mermaid-palette')) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  canvasWrap.classList.add('drag-over');

  // For graph diagrams, highlight the node under the cursor as a connection
  // target, and outline the subgraph/cluster the drop will land in.
  if (isGraphDiagram()) {
    const target = nodeIdFromElement(document.elementFromPoint(e.clientX, e.clientY));
    highlightTarget(target);
    highlightCluster(clusterAtPoint(e.clientX, e.clientY));
  }
});

let lastCluster = null;
function highlightCluster(info) {
  const el = info && info.el;
  if (lastCluster && lastCluster !== el) {
    lastCluster.classList.remove('cluster-drop-highlight');
  }
  if (el) { el.classList.add('cluster-drop-highlight'); lastCluster = el; }
  else lastCluster = null;
}

canvasWrap.addEventListener('dragleave', (e) => {
  // Only clear when leaving the canvas-wrap itself (not when crossing children).
  if (e.target === canvasWrap) {
    canvasWrap.classList.remove('drag-over');
    highlightTarget(null);
    highlightCluster(null);
  }
});

canvasWrap.addEventListener('drop', (e) => {
  e.preventDefault();
  canvasWrap.classList.remove('drag-over');

  const raw = e.dataTransfer.getData('application/x-mermaid-palette');
  highlightTarget(null);
  highlightCluster(null);
  if (!raw) return;

  let payload;
  try { payload = JSON.parse(raw); } catch { return; }

  const def = DIAGRAM_TYPES[payload.type];
  if (!def) return;
  const item = def.groups[payload.gi]?.items[payload.ii];
  if (!item) return;

  let targetId = null;
  let subgraph = null;
  if (isGraphDiagram()) {
    const elAt = document.elementFromPoint(e.clientX, e.clientY);
    const target = nodeIdFromElement(elAt);
    if (target) targetId = target.id;

    // Geometric subgraph hit-test (works over empty space AND over child nodes).
    subgraph = matchSubgraph(clusterAtPoint(e.clientX, e.clientY));

    // If the "node" we hit is actually a subgraph (e.g. an empty one Mermaid
    // rendered as a box), don't make a connection to it — treat it as the
    // container instead.
    if (targetId) {
      const asSub = parseSubgraphs().find(
        s => s.id === targetId || s.title === targetId);
      if (asSub) { subgraph = asSub; targetId = null; }
    }
  }

  const snippet = snippetForDrop(item, targetId);
  appendCode(snippet, subgraph);
});
