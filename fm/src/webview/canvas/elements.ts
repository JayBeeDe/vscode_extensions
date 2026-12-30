import { diagramFamily } from '../diagram/code';
import { edgeOp } from '../diagram/edges';
import { topicFromElement } from '../diagram/mindmap';
import { participantFromElement } from '../diagram/sequence';
import { transitionFromElement } from '../diagram/states';
import { parseSubgraphs } from '../diagram/subgraphs';
import { codeEl, outputEl } from '../editor/dom';

// Detect which Mermaid-rendered node is under the cursor (flowchart only)
// True for diagram families that render as a node/edge graph and therefore
// support the graph editing UX (properties, reconnect, drag-to-connect):
// flowchart, stateDiagram, classDiagram, erDiagram. Detected from the actual
// rendered SVG rather than the dropdown so it stays correct if the code's
// first line disagrees with the selector.
export function isGraphDiagram() {
  const svg = outputEl.querySelector('svg');
  if (!svg) return false;
  return !!svg.querySelector(
    'g.node, g.nodes .node, .edgePaths, g.edgePath, ' +
    'g.statediagram-state, g.classGroup, g.er.entityBox, ' +
    '.relation, .transition, [id^="state-"], [id^="classId-"], ' +
    '[id^="entity-"], [id^="flowchart-"]'
  );
}

export function nodeIdFromElement(el) {
  // Mermaid node ids vary by diagram:
  //   flowchart  : flowchart-A-3 / flowchart-A-0
  //   state      : state-Idle-1  (g.node.statediagram-state)
  //   class      : classId-Animal-7 (g.node, .classGroup)
  //   er         : entity-CUSTOMER-2 (g.node / g.er.entityBox)
  // The clickable target can be the shape, a label, or a child <g>, so we
  // walk up and accept several signals: a `node`/state/class/er class, OR
  // an id that looks like "<prefix>-<id>-<n>".
  if (diagramFamily() === 'mindmap') return topicFromElement(el);
  if (diagramFamily() === 'sequence') return participantFromElement(el);
  if (diagramFamily() === 'state' && (statePointFromElement(el) ||
    el?.closest?.('g.statediagram-note, path.transition, g.edgeLabel'))) return null;
  const NODE_CLASSES = ['node', 'statediagram-state', 'classGroup',
                        'class-group', 'entityBox', 'er'];
  const UUID = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-' +
               '[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
  const PREFIX = '(?:flowchart|state|classId|class|stateDiagram|er|entity)';
  function idFromRaw(raw) {
    if (!raw) return null;
    let m;
    // ER (Mermaid 10.9): entity group  "entity-<NAME>-<uuid>"
    //                    attr label   "text-entity-<NAME>-<uuid>[-attr-..]"
    // Strip the optional "text-" prefix, the required "entity-" prefix, and
    // everything from the uuid onward — leaving just <NAME>.
    m = raw.match(new RegExp('^(?:text-)?entity-(.+?)-' + UUID + '(?:-.*)?$'));
    if (m) return m[1];
    // Generic "<name>-<uuid>" (no entity- prefix) possibly with a suffix.
    m = raw.match(new RegExp('^(.+?)-' + UUID + '(?:-.*)?$'));
    if (m) return m[1];
    // Mermaid v11 prefixes node ids with the diagram container id, e.g.
    // "m1-flowchart-A-0". Strip the container prefix, then recurse.
    m = raw.match(new RegExp('^[A-Za-z][\\w]*-(' + PREFIX + '[-_].+)$'));
    if (m) return idFromRaw(m[1]);
    // Prefixed forms: flowchart-A-0 / state-Idle-1 / classId-Animal-7 / entity-X-2
    m = raw.match(new RegExp('^' + PREFIX + '[-_](.+)[-_]\\d+$'));
    if (m) return m[1];
    m = raw.match(/^[A-Za-z][\w]*[-_](.+)[-_]\d+$/);
    if (m) return m[1];
    m = raw.match(/^(.+)[-_]\d+$/);
    if (m) return m[1];
    // No numeric counter: strip a known prefix only.
    m = raw.match(/^(?:flowchart|state|classId|class|er|entity)[-_](.+)$/);
    if (m) return m[1];
    return raw;
  }
  let node = el;
  while (node && node !== outputEl) {
    const cl = node.classList;
    const hasNodeClass = cl && NODE_CLASSES.some(c => cl.contains(c));
    const raw = node.id || '';
    const isUuidEntity = /-[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(raw);
    const looksLikeNodeId =
      /^(?:flowchart|state|classId|class|er|entity)[-_]/.test(raw) ||
      /[-_]\d+$/.test(raw) || isUuidEntity;
    if (hasNodeClass || (raw && looksLikeNodeId)) {
      const id = idFromRaw(raw);
      if (id) return { el: node, id };
    }
    node = node.parentElement;
  }
  return null;
}

// The start or end point of a state diagram, both written "[*]" in the code. Mermaid names
// them after the state they are in: "m1-state-root_start-0", "m1-state-Ready_end-7".
export function statePointFromElement(el) {
  const node = el && el.closest && el.closest('g.node:not(.statediagram-state)');
  const m = node && diagramFamily() === 'state' && /(?:^|-)state-(.+)_(start|end)-\d+$/.exec(node.id);
  return m ? { el: node, id: '[*]', point: m[2], inside: m[1] === 'root' ? null : m[1] } : null;
}

let lastHighlighted = null;
export function highlightTarget(targetNode) {
  if (lastHighlighted && lastHighlighted !== (targetNode && targetNode.el)) {
    lastHighlighted.classList.remove('node-target-highlight');
  }
  if (targetNode && targetNode.el) {
    targetNode.el.classList.add('node-target-highlight');
    lastHighlighted = targetNode.el;
  } else {
    lastHighlighted = null;
  }
}

// Given a clicked element, find the edge it belongs to and return {source,target}, with
// `nth` for a transition of a state diagram that is not the first one between its states.
export function edgeFromElement(el): { source, target, nth? } {
  const svg = outputEl.querySelector('svg');
  if (!svg) return null;
  if (['mindmap', 'sequence'].includes(diagramFamily())) return null;   // not edited on the canvas

  if (diagramFamily() === 'state') return transitionFromElement(el);

  function parseEdgeId(rawId) {
    // Edge path ids vary by diagram: flowchart "L-A-B-0" / "L_A_B_0",
    // state "edge-Idle-Loading-0", class "id1-Animal-Dog-0", etc.
    // Mermaid v11 prepends the diagram container id, e.g. "m1-L_A_B_0".
    let s = rawId || '';
    let pre = s.match(/^[A-Za-z]\w*-((?:L|edge|edgeL?|e|id\d*)[_-].+)$/);
    if (pre) s = pre[1];
    let m = s.match(/^L[_-](.+)[_-](.+)[_-]\d+$/);
    if (m) return { source: m[1], target: m[2] };
    m = s.match(/^(?:edge|edgeL?|e|id\d*)[_-](.+?)[_-](.+?)[_-]\d+$/);
    if (m) return { source: m[1], target: m[2] };
    m = s.match(/^[A-Za-z]\w*?[_-](.+)[_-]\d+$/);
    if (m) {
      const mid = m[1];
      const parts = mid.split(/[_-]/);
      if (parts.length >= 2) {
        const half = Math.floor(parts.length / 2);
        return { source: parts.slice(0, half).join('-'),
                 target: parts.slice(half).join('-') };
      }
    }
    return null;
  }

  // Flowchart edges are named after the nodes or subgraphs they connect, as in
  // "m1-L_A_B_0". Either name may hold a "_" too: split where both exist.
  function flowchartEdge(rawId) {
    const m = /(?:^|-)L[_-](.+)[_-]\d+$/.exec(rawId || '');
    if (!m || diagramFamily() !== 'flowchart') return null;
    const names = new Set(parseSubgraphs().map(s => s.id));
    svg.querySelectorAll('g.node').forEach(n => {
      const node = nodeIdFromElement(n);
      if (node) names.add(node.id);
    });
    for (let i = 1; i < m[1].length - 1; i++) {
      if (!/[_-]/.test(m[1][i])) continue;
      const source = m[1].slice(0, i), target = m[1].slice(i + 1);
      if (names.has(source) && names.has(target)) return { source, target };
    }
    return null;
  }

  // ER relationships are named after their entities, numbered in the order they
  // appear in the code: "m1-id_entity-CELL-3_entity-FORMAT-4_0".
  function erEdge(rawId) {
    if (diagramFamily() !== 'er') return null;
    const m = /(?:^|[_-])entity-(.+)-\d+_entity-(.+)-\d+_\d+$/.exec(rawId || '');
    return m && { source: m[1], target: m[2] };
  }

  // Parse every edge statement from the code in document order. Class/ER (and
  // some state) edges don't encode endpoints in the rendered DOM id, so we
  // align the Nth rendered path with the Nth edge statement in the source.
  function edgeStatementsFromCode() {
    const fam = diagramFamily();
    const lines = codeEl.value.split('\n');
    const out = [];
    const reEdge = new RegExp(
      '^\\s*([A-Za-z_]\\w*)\\s*' + edgeOp() +
      '(?:\\s*\\|[^|]*\\|)?\\s*([A-Za-z_]\\w*)'
    );
    for (const ln of lines) {
      const t = ln.trim();
      if (!t || /^(flowchart|graph|classDiagram|stateDiagram|erDiagram|subgraph|end|class |state |style |linkStyle|click |direction )/.test(t))
        if (!/[-<>|*o.={}]/.test(t)) continue;
      const m = reEdge.exec(ln);
      if (m) out.push({ source: m[1], target: m[2] });
    }
    return out;
  }

  function nthCodeEdge(idx) {
    const list = edgeStatementsFromCode();
    return (idx >= 0 && idx < list.length) ? list[idx] : null;
  }

  const PATH_SEL =
    '.edgePaths path, g.edgePath path, path.relation, path.transition, ' +
    'path.relationshipLine, .relationshipLabel, path[id^="L"], ' +
    'path[id^="edge"], g.edgePaths path, .edgePath';

  function allEdgePaths() {
    // De-duplicated, document-ordered list of *true* edge path elements,
    // filtered through isEdgePath so the index matches code edge order.
    const seen = new Set();
    const list = [];
    svg.querySelectorAll(PATH_SEL).forEach(p => {
      if (p.tagName === 'path' && !seen.has(p) && isEdgePath(p)) {
        seen.add(p); list.push(p);
      }
    });
    if (list.length === 0) {
      svg.querySelectorAll('path').forEach(p => {
        if (!seen.has(p) && isEdgePath(p)) { seen.add(p); list.push(p); }
      });
    }
    return list;
  }

  // Is this <path> actually an edge/relation line (not a node's shape)?
  function isEdgePath(p) {
    if (!p || p.tagName !== 'path') return false;
    const c = p.getAttribute('class') || '';
    if (/\b(relation|transition|relationshipLine|edge|flowchart-link|messageLine)\b/.test(c))
      return true;
    if (/^L[-_]|^edge|^id\d/.test(p.id || '')) return true;
    // Inside an edge container?
    let a = p.parentElement;
    while (a && a !== svg) {
      const ac = a.getAttribute && (a.getAttribute('class') || '');
      if (ac && /\b(edgePaths|edgePath|relationGroup|relations|edges)\b/.test(ac))
        return true;
      a = a.parentElement;
    }
    return false;
  }

  // 1. Clicked directly on/near an edge path.
  let node = el;
  while (node && node !== svg) {
    const cls = node.classList;
    const looksEdge = cls && (cls.contains('edgePath') ||
      cls.contains('relation') || cls.contains('transition') ||
      cls.contains('relationshipLine'));
    const pathHit = node.tagName === 'path' && isEdgePath(node);
    if (pathHit || looksEdge) {
      const pathEl = node.tagName === 'path'
        ? node
        : (node.querySelector('path[id], path') || node);
      const exact = flowchartEdge(pathEl.id) || erEdge(pathEl.id);
      if (exact) return exact;
      // a) endpoints encoded in the id?
      const byId = pathEl && parseEdgeId(pathEl.id);
      // b) position fallback: which rendered path is this?
      const paths = allEdgePaths();
      const idx = paths.indexOf(pathEl);
      const list = edgeStatementsFromCode();
      const fromCode = (idx !== -1 && idx < list.length) ? list[idx] : null;
      // Trust the id only if it matches a real code edge; otherwise the parse
      // is ambiguous (eg. underscore-separated ids with multi-word names) and
      // the position fallback is more reliable.
      if (byId && list.some(e => e.source === byId.source &&
                                 e.target === byId.target)) return byId;
      if (fromCode) return fromCode;
      if (byId) return byId;
      // c) single-edge diagram: unambiguous
      if (list.length === 1) return list[0];
    }
    node = node.parentElement;
  }

  // 2. Clicked on an edge / relationship label — align by index.
  let lbl = el;
  while (lbl && lbl !== svg) {
    const cls = lbl.classList;
    if (cls && (cls.contains('edgeLabel') ||
        cls.contains('relationshipLabel') || cls.contains('edgeLabels'))) {
      const named = lbl.querySelector('[data-id]');
      const exact = cls.contains('edgeLabel') && named &&
        (flowchartEdge(named.dataset.id) || erEdge(named.dataset.id));
      if (exact) return exact;
      const labels = Array.from(svg.querySelectorAll(
        '.edgeLabels .edgeLabel, .relationshipLabelBox, g.relationshipLabel'));
      const idx = labels.indexOf(lbl);
      const fromCode = idx !== -1 ? nthCodeEdge(idx) : null;
      if (fromCode) return fromCode;
      const paths = allEdgePaths();
      if (idx !== -1 && paths[idx]) {
        const p = parseEdgeId(paths[idx].id);
        if (p) return p;
      }
      const list = edgeStatementsFromCode();
      if (list.length === 1) return list[0];
    }
    lbl = lbl.parentElement;
  }
  return null;
}
