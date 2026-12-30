import { $t } from '../i18n';
import { isGraphDiagram, nodeIdFromElement, statePointFromElement } from './elements';
import { appendCode, diagramFamily } from '../diagram/code';
import { newConnectorStatement, reconnectEdge } from '../diagram/edges';
import { PARTICIPANT_PARTS } from '../diagram/sequence';
import { compositeState } from '../diagram/states';
import { outputEl, statusEl } from '../editor/dom';

// Edge dragging: press on a flowchart node, drag to another node, release to
// append an arrow to the code. Threshold-based so plain clicks do nothing.
export const DRAG_THRESHOLD_PX = 5;

export function attachEdgeDragging() {
  const svg = outputEl.querySelector('svg');
  if (!svg || diagramFamily() === 'mindmap') return;
  if (diagramFamily() === 'sequence') {
    svg.querySelectorAll(PARTICIPANT_PARTS).forEach(part => {
      // The text of a box at the bottom is beside it, in its group.
      const el = (part.matches('rect.actor-bottom') ? part.parentElement : part) as SVGElement;
      el.style.cursor = 'crosshair';
      el.addEventListener('mousedown', onNodeMouseDown);
    });
    return;
  }
  if (!isGraphDiagram()) return;
  // Bind drag-to-connect to every node-like group across families:
  // flowchart g.node, ER entity boxes, class groups, state states.
  const nodeSel = 'g.node, g.nodes .node, g.er.entityBox, g.entityBox, ' +
                  'g[id^="entity-"], g.classGroup, g[id^="classId-"], ' +
                  'g.statediagram-state, g[id^="state-"], g[id^="flowchart-"]';
  const boundNodes = new Set();
  svg.querySelectorAll(nodeSel).forEach(nodeEl => {
    if (boundNodes.has(nodeEl)) return;
    boundNodes.add(nodeEl);
    (nodeEl as SVGElement).style.cursor = (nodeEl as SVGElement).style.cursor || 'crosshair';
    nodeEl.addEventListener('mousedown', onNodeMouseDown);
  });
  // Edge / relation paths get the grab cursor + endpoint-reconnect handler.
  // ER relationship lines (and some class relations) carry no id attribute,
  // so we must NOT require [id]; instead we filter with isRelationPath().
  function isRelationPath(p) {
    if (!p || p.tagName !== 'path') return false;
    const c = p.getAttribute('class') || '';
    if (/\b(relation|transition|relationshipLine|edge|flowchart-link)\b/.test(c))
      return true;
    if (/^L[-_]|^edge|^id\d/.test(p.id || '')) return true;
    let a = p.parentElement;
    while (a && a !== svg) {
      const ac = (a.getAttribute && a.getAttribute('class')) || '';
      if (/\b(edgePaths|edgePath|relationGroup|relations|edges)\b/.test(ac))
        return true;
      a = a.parentElement;
    }
    return false;
  }
  const seen = new Set();
  svg.querySelectorAll(
    '.edgePaths path, g.edgePath path, path.relation, path.transition, ' +
    'path.relationshipLine, g.edgePaths path, path[id^="L"], path[id^="edge"]'
  ).forEach(p => {
    if (seen.has(p) || !isRelationPath(p)) return;
    seen.add(p);
    (p as SVGElement).style.cursor = 'pointer';
    p.addEventListener('mousedown', onEdgeEndpointMouseDown);
  });
  // Catch-all: any remaining path that is a relation but was missed above.
  svg.querySelectorAll('path').forEach(p => {
    if (seen.has(p) || !isRelationPath(p)) return;
    seen.add(p);
    (p as SVGElement).style.cursor = 'pointer';
    p.addEventListener('mousedown', onEdgeEndpointMouseDown);
  });
}

// What a connection may start from, or end on: a node, or the start or end point of a state
// diagram, but nothing goes to the start nor from the end.
function connectionEnd(el, which: 'source' | 'target'): { el, id, point?, inside? } {
  const point = statePointFromElement(el);
  if (point) return point.point === (which === 'source' ? 'start' : 'end') ? point : null;
  return nodeIdFromElement(el);
}

function onNodeMouseDown(e) {
  if (e.button !== 0) return;
  const source = connectionEnd(e.target, 'source');
  if (!source) return;
  e.preventDefault();
  e.stopPropagation();

  const startX = e.clientX, startY = e.clientY;
  let dragging = false;
  let overlay = null, line = null;
  let lastTarget = null;

  function startDragVisual() {
    const rect = source.el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    overlay = document.createElement('div');
    overlay.className = 'edge-drag-overlay';

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const ov = document.createElementNS(SVG_NS, 'svg');

    const defs = document.createElementNS(SVG_NS, 'defs');
    const marker = document.createElementNS(SVG_NS, 'marker');
    marker.setAttribute('id', 'edge-drag-arrow');
    marker.setAttribute('viewBox', '0 0 10 10');
    marker.setAttribute('markerWidth', '8');
    marker.setAttribute('markerHeight', '8');
    marker.setAttribute('refX', '8');
    marker.setAttribute('refY', '5');
    marker.setAttribute('orient', 'auto');
    const arrow = document.createElementNS(SVG_NS, 'path');
    arrow.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
    arrow.style.fill = 'var(--accent, rgb(23, 95, 165))';
    marker.appendChild(arrow);
    defs.appendChild(marker);
    ov.appendChild(defs);

    line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', cx);
    line.setAttribute('y1', cy);
    line.setAttribute('x2', cx);
    line.setAttribute('y2', cy);
    line.style.stroke = 'var(--accent, rgb(23, 95, 165))';
    line.setAttribute('stroke-width', '2.5');
    line.setAttribute('stroke-dasharray', '6,4');
    line.setAttribute('marker-end', 'url(#edge-drag-arrow)');
    ov.appendChild(line);

    overlay.appendChild(ov);
    document.body.appendChild(overlay);
  }

  function setTarget(target) {
    if (lastTarget && lastTarget.el !== (target && target.el)) {
      lastTarget.el.classList.remove('node-target-highlight');
      lastTarget = null;
    }
    if (target && (target.id !== source.id || target.point)) {
      target.el.classList.add('node-target-highlight');
      lastTarget = target;
    }
  }

  let _raf = 0, _last = null;
  function _flush() {
    _raf = 0;
    if (!dragging || !_last) return;
    line.setAttribute('x2', _last.x);
    line.setAttribute('y2', _last.y);
    // elementFromPoint forces layout; do it at most once per frame. The
    // display toggle is needed so the overlay doesn't shadow the real node.
    overlay.style.pointerEvents = 'none';
    overlay.style.visibility = 'hidden';
    const el = document.elementFromPoint(_last.x, _last.y);
    overlay.style.visibility = '';
    setTarget(connectionEnd(el, 'target'));
  }
  function onMove(ev) {
    const dx = ev.clientX - startX, dy = ev.clientY - startY;
    if (!dragging && (dx * dx + dy * dy) >= DRAG_THRESHOLD_PX * DRAG_THRESHOLD_PX) {
      dragging = true;
      startDragVisual();
    }
    if (!dragging) return;
    _last = { x: ev.clientX, y: ev.clientY };
    if (!_raf) _raf = requestAnimationFrame(_flush);
  }

  function onUp(ev) {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    if (_raf) { cancelAnimationFrame(_raf); _raf = 0; }
    if (!dragging) return;

    overlay.style.display = 'none';
    const el = document.elementFromPoint(ev.clientX, ev.clientY);
    const target = connectionEnd(el, 'target');

    overlay.remove();
    if (lastTarget) lastTarget.el.classList.remove('node-target-highlight');

    if (!target || (target.id === source.id && !target.point)) return;
    // "[*]" is the point of the state it is written in.
    const inside = source.point ? source.inside : target.point ? target.inside : null;
    if (source.point && target.point && source.inside !== target.inside) return;
    const block = inside && compositeState(inside);
    if (inside && !block) return;
    appendCode(newConnectorStatement(source.id, target.id), block);
  }

  document.addEventListener('mousemove', onMove, { passive: true });
  document.addEventListener('mouseup', onUp);
}

// Press on an existing edge near one of its ends, drag that endpoint to a
// different node, release to rewrite that edge in the code.
function onEdgeEndpointMouseDown(e) {
  if (e.button !== 0) return;
  const path = e.currentTarget;
  const m = (path.id || '').match(/^L[_-](.+)[_-](.+)[_-]\d+$/);
  if (!m) return;
  const edge = { source: m[1], target: m[2] };

  // Path geometry: decide whether the press is closer to start or end.
  let len;
  try { len = path.getTotalLength(); } catch { return; }
  if (!len) return;
  const ptStart = path.getPointAtLength(0);
  const ptEnd   = path.getPointAtLength(len);
  const svgRect = path.ownerSVGElement.getBoundingClientRect();
  const vb = path.ownerSVGElement.viewBox.baseVal;
  const sx = vb && vb.width ? svgRect.width / vb.width : 1;
  const sy = vb && vb.height ? svgRect.height / vb.height : 1;
  const startScreen = { x: svgRect.left + ptStart.x * sx, y: svgRect.top + ptStart.y * sy };
  const endScreen   = { x: svgRect.left + ptEnd.x * sx,   y: svgRect.top + ptEnd.y * sy };
  const dStart = Math.hypot(e.clientX - startScreen.x, e.clientY - startScreen.y);
  const dEnd   = Math.hypot(e.clientX - endScreen.x,   e.clientY - endScreen.y);
  const whichEnd = dStart <= dEnd ? 'source' : 'target';
  const anchor = whichEnd === 'source' ? endScreen : startScreen; // fixed pivot

  e.preventDefault();
  e.stopPropagation();

  const startX = e.clientX, startY = e.clientY;
  let dragging = false, overlay = null, line = null, lastTarget = null;

  function startVisual() {
    overlay = document.createElement('div');
    overlay.className = 'edge-drag-overlay';
    const NS = 'http://www.w3.org/2000/svg';
    const ov = document.createElementNS(NS, 'svg');
    const defs = document.createElementNS(NS, 'defs');
    const mk = document.createElementNS(NS, 'marker');
    mk.setAttribute('id', 'edge-reconnect-arrow');
    mk.setAttribute('viewBox', '0 0 10 10');
    mk.setAttribute('markerWidth', '8'); mk.setAttribute('markerHeight', '8');
    mk.setAttribute('refX', '8'); mk.setAttribute('refY', '5');
    mk.setAttribute('orient', 'auto');
    const ar = document.createElementNS(NS, 'path');
    ar.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
    ar.setAttribute('fill', 'rgb(214, 122, 23)');
    mk.appendChild(ar); defs.appendChild(mk); ov.appendChild(defs);
    line = document.createElementNS(NS, 'line');
    line.setAttribute('x1', anchor.x); line.setAttribute('y1', anchor.y);
    line.setAttribute('x2', anchor.x); line.setAttribute('y2', anchor.y);
    line.setAttribute('stroke', 'rgb(214, 122, 23)');
    line.setAttribute('stroke-width', '2.5');
    line.setAttribute('stroke-dasharray', '6,4');
    line.setAttribute('marker-end', 'url(#edge-reconnect-arrow)');
    ov.appendChild(line);
    overlay.appendChild(ov);
    document.body.appendChild(overlay);
    path.classList.add('node-target-highlight');
  }

  function setTarget(t) {
    if (lastTarget && lastTarget.el !== (t && t.el)) {
      lastTarget.el.classList.remove('node-target-highlight');
      lastTarget = null;
    }
    if (t) { t.el.classList.add('node-target-highlight'); lastTarget = t; }
  }

  let _raf = 0, _last = null;
  function _flush() {
    _raf = 0;
    if (!dragging || !_last) return;
    line.setAttribute('x2', _last.x);
    line.setAttribute('y2', _last.y);
    overlay.style.visibility = 'hidden';
    const el = document.elementFromPoint(_last.x, _last.y);
    overlay.style.visibility = '';
    setTarget(nodeIdFromElement(el));
  }
  function onMove(ev) {
    const dx = ev.clientX - startX, dy = ev.clientY - startY;
    if (!dragging && (dx*dx + dy*dy) >= DRAG_THRESHOLD_PX * DRAG_THRESHOLD_PX) {
      dragging = true; startVisual();
    }
    if (!dragging) return;
    _last = { x: ev.clientX, y: ev.clientY };
    if (!_raf) _raf = requestAnimationFrame(_flush);
  }

  function onUp(ev) {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    if (_raf) { cancelAnimationFrame(_raf); _raf = 0; }
    path.classList.remove('node-target-highlight');
    if (!dragging) return;
    overlay.style.display = 'none';
    const el = document.elementFromPoint(ev.clientX, ev.clientY);
    const drop = nodeIdFromElement(el);
    overlay.remove();
    if (lastTarget) lastTarget.el.classList.remove('node-target-highlight');

    if (!drop) return;
    const keepEnd = whichEnd === 'source' ? edge.target : edge.source;
    if (drop.id === keepEnd) return;          // would make a self-loop end-swap
    const fixedEndId = whichEnd === 'source' ? edge.source : edge.target;
    if (drop.id === fixedEndId) return;        // no change

    const ok = reconnectEdge(edge.source, edge.target, whichEnd, drop.id);
    if (!ok) {
      const message = $t('status.edgeNotRewired', { source: edge.source, target: edge.target });
      statusEl.textContent = message;
      setTimeout(() => {
        if (statusEl.textContent === message) statusEl.textContent = '';
      }, 2500);
    }
  }

  document.addEventListener('mousemove', onMove, { passive: true });
  document.addEventListener('mouseup', onUp);
}
