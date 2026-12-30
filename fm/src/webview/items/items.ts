import { $t } from '../i18n';
import { edgeFromElement, nodeIdFromElement } from '../canvas/elements';
import { _vsxFlashStatus } from '../canvas/keyboardDelete';
import { diagramFamily } from '../diagram/code';
import { ER_CARD, deleteEdge, erCardLabel, readEdge, setEdge } from '../diagram/edges';
import { applyElementStyle, borderTypeOf, readElementStyle } from '../diagram/elementStyle';
import { parseMembers, writeMembers } from '../diagram/members';
import { describeTopic } from '../diagram/mindmap';
import { describeParticipant, participantElement } from '../diagram/sequence';
import {
  decodeMermaidLabel, deleteNode, getNodeLabelFromCode, renameNode, sanitizeId,
  uniqueElementId,
} from '../diagram/nodes';
import { describeTransition } from '../diagram/states';
import {
  clusterInfoFromElement, matchSubgraph, parseSubgraphs, renameSubgraph,
} from '../diagram/subgraphs';
import { codeEl, outputEl } from '../editor/dom';
import {
  MAX_RECENT_COLORS, addRecentColor, extractColorsFromCode, recentColors,
} from '../fields/colors';

// Pull every hex color out of the current code and merge into the recent
// list (without disturbing the user's own most-recent order — chart
// colors land at the END so user picks always stay on top).
function seedRecentsFromChart() {
  const chart = extractColorsFromCode(codeEl ? codeEl.value : '');
  chart.forEach(hex => {
    if (!recentColors.includes(hex)) recentColors.push(hex);
  });
  if (recentColors.length > MAX_RECENT_COLORS) {
    recentColors.length = MAX_RECENT_COLORS;
  }
}

// ---- Items: { type: 'edge', source, target } | { type: 'node' | 'subgraph', id }

export function itemFromElement(target) {
  // Edge / relation FIRST. In class & ER diagrams the relation paths and the
  // node groups are siblings, and the permissive node matcher can otherwise
  // greedily claim a relation click. Resolving the edge first prevents that.
  const edge = edgeFromElement(target);
  if (edge) return { type: 'edge', ...edge };
  const node = nodeIdFromElement(target);
  if (node) return { type: 'node', id: node.id };
  const sg = matchSubgraph(clusterInfoFromElement(target));
  return sg ? { type: 'subgraph', id: sg.id } : null;
}

export const sameItem = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The drawn element of an item, or null when the diagram has none.
export function itemElement(key) {
  const svg = outputEl.querySelector('svg');
  if (!svg) return null;
  if (key.type === 'node' && diagramFamily() === 'sequence') return participantElement(key.id);
  const selector = key.type === 'edge' ? 'path' : key.type === 'subgraph' ? 'g.cluster'
    : 'g.node, g.entityBox, g.classGroup, g.statediagram-state';
  return Array.from(svg.querySelectorAll(selector)).find(el =>
    !el.closest('defs, marker') &&
    !(key.type === 'edge' && el.closest('g.node')) &&
    sameItem(itemFromElement(el), key)) || null;
}

// What to show to edit an item: { title, fields, deleteLabel, apply, remove }.
// Each field is { name, kind, args }, plain data that can be sent to the side
// bar. apply() takes the values by field name and returns the item, which a new
// name gives another id.
export function describeItem(key): any {
  seedRecentsFromChart();
  if (key.type === 'edge') return diagramFamily() === 'state' ? describeTransition(key) : describeEdge(key);
  if (key.type === 'node') {
    const fam = diagramFamily();
    return fam === 'mindmap' ? describeTopic(key) : fam === 'sequence' ? describeParticipant(key) : describeNode(key);
  }
  return describeSubgraph(key);
}

function describeEdge(key) {
  const { source, target } = key;
  const fam = diagramFamily();
  const cur = readEdge(source, target);
  const label = { name: 'label', kind: 'text', args: [$t('fields.label'), cur.label || ''] };
  let fields;

  if (fam === 'class') {
    // Class relations have no free-text edge label in Mermaid syntax,
    // so only relation type + direction are editable here.
    fields = [
      { name: 'relation', kind: 'select', args: [$t('fields.relation'), [
        ['inheritance', `${$t('options.relation.inheritance')}  ──▷`],
        ['composition', `${$t('options.relation.composition')}  ◆──`],
        ['aggregation', `${$t('options.relation.aggregation')}  ◇──`],
        ['association', `${$t('options.relation.association')}  ──>`],
        ['dependency',  `${$t('options.relation.dependency')}  ┄┄>`],
        ['realization', `${$t('options.relation.realization')}  ┄┄▷`],
        ['link',        `${$t('options.relation.link')}  ───`],
      ], cur.relation || 'association'] },
      { name: 'direction', kind: 'select', args: [$t('fields.direction'), [
        ['start-end', $t('options.direction.startEnd')],
        ['bi', $t('options.direction.both')],
        ['none', $t('options.direction.none')],
      ], cur.direction || 'start-end'] },
    ];
  } else if (fam === 'er') {
    const cards = [
      ['one-one',     `${$t('cardinality.oneOne')}  ||──||`],
      ['one-many',    `${$t('cardinality.oneMany')}  ||──o{`],
      ['many-many',   `${$t('cardinality.manyMany')}  }o──o{`],
      ['zero-one',    `${$t('cardinality.zeroOne')}  |o──||`],
      ['one-or-many', `${$t('cardinality.oneOrMany')}  ||──|{`],
    ];
    if (!ER_CARD[cur.cardinality]) cards.unshift([cur.cardinality, erCardLabel(cur.cardinality)]);
    fields = [label, { name: 'cardinality', kind: 'select', args: [$t('fields.cardinality'), cards, cur.cardinality] }];
  } else {
    // flowchart / graph: direction + line style + arrowhead.
    fields = [
      label,
      { name: 'direction', kind: 'select', args: [$t('fields.arrowDirection'), [
        ['start-end', $t('options.arrow.startEnd')],
        ['bi', $t('options.arrow.both')],
        ['none', $t('options.arrow.none')],
      ], cur.direction || 'start-end'] },
      { name: 'lineStyle', kind: 'select', args: [$t('fields.lineStyle'), [
        ['solid', `${$t('options.line.solid')}  ───`],
        ['thick', `${$t('options.line.thick')}  ━━━`],
        ['dotted', `${$t('options.line.dotted')}  ┄┄┄`],
      ], cur.lineStyle || 'solid'] },
      { name: 'head', kind: 'select', args: [$t('fields.arrowhead'), [
        ['arrow', `${$t('options.head.arrow')}  →`],
        ['circle', `${$t('options.head.circle')}  ─o`],
        ['cross', `${$t('options.head.cross')}  ─x`],
      ], cur.head || 'arrow'] },
    ];
  }

  const kind = fam === 'class' ? 'relation' : fam === 'er' ? 'relationship' : 'edge';
  const notFound = $t('status.edgeNotFound', { source, target });
  return {
    title: `${$t(`items.${kind}.edit`)}  ${source} → ${target}`,
    fields,
    deleteLabel: $t(`items.${kind}.delete`),
    apply: (values) => {
      if (!setEdge(source, target, { label: '', ...values })) _vsxFlashStatus(notFound);
      return key;
    },
    remove: () => {
      _vsxFlashStatus(deleteEdge(source, target)
        ? $t(`items.${kind}.removed`, { name: `${source}→${target}` }) : notFound);
    },
  };
}

// Fields shared by nodes and subgraphs, from the element's `style` line.
function styleFields(id) {
  const st = readElementStyle(id);
  const border = borderTypeOf(st);
  const borders = [
    ['default', $t('options.border.default')], ['solid', $t('options.border.solid')],
    ['dashed', $t('options.border.dashed')], ['dotted', $t('options.border.dotted')],
  ];
  if (border === 'custom') borders.unshift(['custom', $t('options.border.custom')]);
  return {
    border,
    fields: [
      { name: 'border', kind: 'select', args: [$t('fields.border'), borders, border] },
      { name: 'fill', kind: 'color', args: [$t('fields.fill'), st['fill'] || ''] },
      { name: 'stroke', kind: 'color', args: [$t('fields.stroke'), st['stroke'] || ''] },
    ],
    apply: (toId, values) => {
      addRecentColor(values.fill);
      addRecentColor(values.stroke);
      applyElementStyle(toId, {
        fill: values.fill, stroke: values.stroke,
        // Not when unchanged, so that a line written by hand is kept as it is.
        borderType: values.border === border ? '' : values.border,
      });
    },
  };
}

function describeNode(key) {
  const { id } = key;
  const fam = diagramFamily();
  // For flowchart the visible label is the node's text. For class/state/
  // er the node's textContent includes members/transitions, so fall back
  // to the id.
  let current = id;
  if (fam === 'flowchart' || fam === 'other') {
    // Prefer the source declaration so multi-line labels (stored as
    // the `\n` escape) round-trip back as real newlines into the
    // textarea. Fall back to textContent for nodes that only appear
    // in an edge (no `Id[label]` declaration in the code).
    const el = itemElement(key);
    current = getNodeLabelFromCode(id) || (el && (el.textContent || '').trim()) || id;
  }
  const style = styleFields(id);
  const fields = [{ name: 'name', kind: 'text', args: [$t('fields.name'), current] }];

  // ER & class also get an add/remove member editor.
  const hasMembers = fam === 'er' || fam === 'class';
  const members = hasMembers ? parseMembers(id, fam) : [];
  if (fam === 'er') {
    fields.push({ name: 'members', kind: 'list', args: [$t('fields.attributes'), [
      { key: 'type', kind: 'text', placeholder: $t('fields.attributeType'), cls: 'f-type' },
      { key: 'name', kind: 'text', placeholder: $t('fields.attributeName'), cls: 'f-name' },
      { key: 'key', kind: 'select', cls: 'f-vis', options: [
        ['', '—'], ['PK', 'PK'], ['FK', 'FK'], ['UK', 'UK'] ] },
    ], members, $t('fields.addAttribute')] });
  } else if (fam === 'class') {
    fields.push({ name: 'members', kind: 'list', args: [$t('fields.members'), [
      { key: 'vis', kind: 'select', cls: 'f-vis', options: [
        ['', '—'], ['+', '+ public'], ['-', '- private'],
        ['#', '# protected'], ['~', '~ package'] ] },
      { key: 'sig', kind: 'text', cls: 'f-name',
        placeholder: $t('fields.memberSignature') },
    ], members, $t('fields.addMember')] });
  }
  fields.push(...style.fields);
  // Blank rows are not members, and an unchanged list is not written again.
  const written = (rows) => JSON.stringify(rows
    .map(r => (fam === 'er' ? [r.type, r.name, r.key] : [r.vis, r.sig]).map(v => (v || '').trim()))
    .filter(r => (fam === 'er' ? r[0] || r[1] : r[1])));

  const kind = fam === 'er' ? 'entity' : fam === 'class' ? 'class' : 'node';
  return {
    title: $t(`items.${kind}.edit`),
    fields,
    deleteLabel: $t(`items.${kind}.delete`),
    apply: (values) => {
      const name = values.name.trim();
      const willRename = !!name && name !== current;
      // Compute the new id ONCE, before renaming. Recomputing after the
      // rename would see the new token already in use and bump it to
      // "Name2", which then makes writeMembers create a duplicate block.
      const newId = willRename ? uniqueElementId(sanitizeId(name), id) : id;
      if (willRename) renameNode(id, name, newId);
      if (hasMembers && written(values.members) !== written(members)) {
        writeMembers(newId, fam, values.members);
      }
      style.apply(newId, values);
      return { type: 'node', id: newId };
    },
    remove: () => {
      deleteNode(id);
      _vsxFlashStatus($t(`items.${kind}.removed`, { name: id }));
    },
  };
}

function describeSubgraph(key) {
  const sg = parseSubgraphs().find(s => s.id === key.id);
  // Decode `\n` so a multi-line title pre-fills as actual newlines.
  const curTitle = decodeMermaidLabel(sg.title || sg.id);
  const style = styleFields(sg.id);
  return {
    title: $t('items.subgraph.edit'),
    fields: [{ name: 'name', kind: 'text', args: [$t('fields.title'), curTitle] }, ...style.fields],
    apply: (values) => {
      const name = values.name.trim();
      const willRename = !!name && name !== curTitle;
      const newId = willRename ? uniqueElementId(sanitizeId(name), sg.id) : sg.id;
      if (willRename) renameSubgraph(sg, name);
      style.apply(newId, values);
      return { type: 'subgraph', id: newId };
    },
  };
}
