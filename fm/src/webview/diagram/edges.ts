import { $t, PageKey } from '../i18n';
import { scheduleRender } from '../canvas/render';
import { diagramFamily } from './code';
import { decodeMermaidLabel, encodeMermaidLabel, escForRegex, labelNeedsQuotes } from './nodes';
import { newMessage } from './sequence';
import { codeEl } from '../editor/dom';
import { armedConnector } from '../toolbar/palette';

// Delete a single edge line connecting source ↔ target (in either order).
// Removes the first matching line so multi-edge graphs strip exactly one
// edge per call, mirroring how setEdge / readEdge target a single statement.
//
// Strategy: scan line by line. A line matches `a → b` when, after stripping
// |label| segments (so identifiers that only appear inside a label don't
// confuse us), `a` appears as a standalone token BEFORE `b`, and there's an
// edge operator between them. We prefer source-then-target order, then fall
// back to the reversed order — same dispatch setEdge uses, so the direction
// the user clicked maps onto the right code line in multi-edge graphs.
export function deleteEdge(source, target) {
  if (!source || !target) return false;
  const edgeOpRe = new RegExp(edgeOp());
  // An ER operator holds "|" itself: only the others have a |label| to skip.
  const pipeLabels = diagramFamily() !== 'er';
  function tryOrder(a, b) {
    const aRe = new RegExp('(^|[^\\w])' + escForRegex(a) + '(?![\\w])');
    const bRe = new RegExp('(^|[^\\w])' + escForRegex(b) + '(?![\\w])');
    const lines = codeEl.value.split('\n');
    let removed = false;
    const kept = lines.filter((line, i) => {
      if (removed || i === 0) return true; // never touch the header line
      if (!edgeOpRe.test(line)) return true;
      const bare = pipeLabels ? line.replace(/\|[^|]*\|/g, '') : line;
      const aHit = aRe.exec(bare);
      const bHit = bRe.exec(bare);
      if (!aHit || !bHit) return true;
      const aIdx = aHit.index + aHit[1].length;
      // Use lastIndexOf for b so a→b vs b→a is disambiguated correctly.
      const bIdx = bare.lastIndexOf(b);
      if (aIdx >= bIdx) return true;
      const between = bare.slice(aIdx + a.length, bIdx);
      if (!edgeOpRe.test(between)) return true;
      removed = true;
      return false;
    });
    if (!removed) return false;
    codeEl.value = kept.join('\n');
    scheduleRender();
    return true;
  }
  return tryOrder(source, target) || tryOrder(target, source);
}

// Add or replace the label on the edge between source and target.
function labelEdge(source, target, newLabel) {
  const code = codeEl.value;
  const label = newLabel.trim();
  // Permissive link token: optional head (< x o), a run of - . = ~,
  // optional tail (> x o). Covers --> --- -.-> -.- ==> === --x --o
  // <--> <-.-> <==> o--o x--x ~~~ and length-padded variants (---->).
  const LINK = '[<xo]?[-.=~]+[->xo]?';

  function tryOrder(a, b) {
    const re = new RegExp(
      '(^|[^\\w])(' + escForRegex(a) + ')([ \\t]*)(' + LINK + ')' +
      '([ \\t]*\\|[^|]*\\|)?([ \\t]*)(' + escForRegex(b) + ')(?![\\w])'
    );
    const m = re.exec(code);
    if (!m) return false;
    const op = m[4];
    const mid = label ? `|${label}|` : '';
    const replacement = `${m[1]}${m[2]}${m[3]}${op}${mid}${m[6]}${m[7]}`;
    codeEl.value = code.slice(0, m.index) + replacement +
                   code.slice(m.index + m[0].length);
    scheduleRender();
    return true;
  }

  // Try the reported direction first; for bidirectional arrows Mermaid's edge
  // id can be in the opposite order from the code, so fall back to the reverse.
  return tryOrder(source, target) || tryOrder(target, source);
}

// ---- Flowchart / graph arrows -------------------------------------------
// direction: start-end | bi | none ; lineStyle: solid | thick | dotted
// head: arrow | circle | cross (only meaningful for directed solid/thick)
function buildArrow(direction, lineStyle, head) {
  const body = lineStyle === 'thick' ? '==' :
               lineStyle === 'dotted' ? '-.-' : '--';
  const tail = head === 'circle' ? 'o' : head === 'cross' ? 'x' : '>';
  if (direction === 'none') {
    if (lineStyle === 'thick') return '===';
    if (lineStyle === 'dotted') return '-.-';
    return '---';
  }
  if (direction === 'bi') {
    const h = head === 'circle' ? 'o' : head === 'cross' ? 'x' : '';
    if (lineStyle === 'thick') return h ? `${h}==${h||'='}` : '<==>';
    if (lineStyle === 'dotted') return h ? `${h}-.-${h}` : '<-.->';
    return h ? `${h}--${h}` : '<-->';
  }
  // directed start→end
  if (lineStyle === 'thick') return tail === '>' ? '==>' : `==${tail}`;
  if (lineStyle === 'dotted') return tail === '>' ? '-.->' : `-.-${tail}`;
  return tail === '>' ? '-->' : `--${tail}`;
}

// ---- Class diagram relations --------------------------------------------
// relation: inheritance|composition|aggregation|association|dependency|
//           realization|link  ; direction reverses the marker side.
const CLASS_REL = {
  inheritance:  ['<|--', '--|>'],
  composition:  ['*--',  '--*'],
  aggregation:  ['o--',  '--o'],
  association:  ['<--',  '-->'],
  dependency:   ['<..',  '..>'],
  realization:  ['<|..', '..|>'],
  link:         ['--',   '--'],
};
function buildClassRel(relation, direction) {
  const pair = CLASS_REL[relation] || CLASS_REL.association;
  // direction 'start-end' = marker points at target (use the "-->" form);
  // 'bi' uses a plain line; 'none' = link.
  if (direction === 'none') return '--';
  if (direction === 'bi') {
    if (relation === 'association') return '<-->';
    if (relation === 'dependency') return '<..>';
    return '--';
  }
  return pair[1];
}
function parseClassRel(op) {
  for (const [name, pair] of Object.entries(CLASS_REL)) {
    if (op === pair[0] || op === pair[1]) return name;
  }
  if (op === '<-->' ) return 'association';
  if (op === '<..>') return 'dependency';
  return 'association';
}

// ---- ER diagram cardinality ---------------------------------------------
// card: one-one|one-many|many-many|zero-one|one-or-many ; identifying solid.
export const ER_CARD = {
  'one-one':     '||--||',
  'one-many':    '||--o{',
  'many-many':   '}o--o{',
  'zero-one':    '|o--||',
  'one-or-many': '||--|{',
};
// Every operator is a left end, a line and a right end.
const ER_LEFT: Record<string, PageKey> = {
  '||': 'cardinality.ends.one', '|o': 'cardinality.ends.zeroOrOne',
  '}|': 'cardinality.ends.oneOrMore', '}o': 'cardinality.ends.zeroOrMore',
};
const ER_RIGHT: Record<string, PageKey> = {
  '||': 'cardinality.ends.one', 'o|': 'cardinality.ends.zeroOrOne',
  '|{': 'cardinality.ends.oneOrMore', 'o{': 'cardinality.ends.zeroOrMore',
};
const ER_OP = '(?:\\|\\||\\|o|\\}\\||\\}o)(?:--|\\.\\.|\\.-|-\\.)(?:\\|\\||o\\||\\|\\{|o\\{)';
// The name of the cardinality, or the operator itself when it has none.
function parseErCard(op) {
  for (const [k, v] of Object.entries(ER_CARD)) if (op === v) return k;
  return op;
}
// "Zero or more to zero or one  }o──o|"
export function erCardLabel(op) {
  const words = $t('cardinality.between', {
    left: $t(ER_LEFT[op.slice(0, 2)]), right: $t(ER_RIGHT[op.slice(-2)]),
  });
  const line = op.slice(2, -2) === '--' ? '──' : '┄┄';
  return `${words[0].toUpperCase()}${words.slice(1)}  ${op.slice(0, 2)}${line}${op.slice(-2)}`;
}
// A relationship name is one plain word, or quoted.
function erLabelNeedsQuotes(text) {
  return !/^[A-Za-z_][\w-]*$/.test(text) ||
    /^(?:to|optionally|one|only|zero|many|style|class|classDef|title|u)$/i.test(text);
}

// Known connector operators across families, longest-first so the regex
// alternation matches greedily-correctly and never swallows a |label| or
// ": label". Those of ER diagrams are apart, in ER_OP.
const EDGE_OPS = [
  '<-\\.->', '<==>', '<-->', '<\\.\\.>',
  '<\\|--', '--\\|>', '<\\|\\.\\.', '\\.\\.\\|>', '\\*--', '--\\*',
  '<\\.\\.', '\\.\\.>',
  '-\\.->', '-\\.-', '===', '==>', '==x', '==o',
  '<--', '-->', 'o--', '--o', '--x', '---', '--', '\\|\\|',
];
const EDGE_OP = '(?:' + EDGE_OPS.join('|') + ')';
// The operators of the current diagram family.
export function edgeOp() {
  return diagramFamily() === 'er' ? `(?:${ER_OP})` : EDGE_OP;
}

function buildConnector(opts) {
  const fam = diagramFamily();
  if (fam === 'class')
    return buildClassRel(opts.relation || 'association', opts.direction);
  if (fam === 'er')
    return ER_CARD[opts.cardinality] ||
      (new RegExp(`^${ER_OP}$`).test(opts.cardinality) ? opts.cardinality : ER_CARD['one-many']);
  if (fam === 'state') return '-->';
  return buildArrow(opts.direction, opts.lineStyle, opts.head);
}

// A sensible default relation statement when the user drags a brand-new
// connection between two nodes, using the syntax of the current family.
export function newConnectorStatement(src, tgt) {
  const statement = connectorStatement(src, tgt);
  return diagramFamily() === 'sequence' ? newMessage(statement) : statement;
}

function connectorStatement(src, tgt) {
  // If the user has armed a connector in the palette, instantiate its snippet
  // with the dragged endpoints. Convention: the FIRST literal "A" or "B" in
  // the snippet is the source; the OTHER letter is the target. This handles
  // "normal" templates like `A --> B` and reversed ones like `B-->>A: reply`.
  if (armedConnector && armedConnector.item && armedConnector.item.snippet) {
    let firstSeen = null;
    return armedConnector.item.snippet.replace(/\b([AB])\b/g, (_, letter) => {
      if (firstSeen === null) { firstSeen = letter; return src; }
      return letter === firstSeen ? src : tgt;
    });
  }
  const fam = diagramFamily();
  if (fam === 'er')
    // ER requires a relationship verb label after the cardinality.
    return `${src} ||--o{ ${tgt} : relates`;
  if (fam === 'class')
    return `${src} --> ${tgt}`;          // plain association
  if (fam === 'state')
    return `${src} --> ${tgt}`;
  if (fam === 'sequence')
    return `${src}->>${tgt}: message`;
  return `${src} --> ${tgt}`;            // flowchart / graph
}

export function setEdge(source, target, opts) {
  const code = codeEl.value;
  const fam = diagramFamily();
  const usesColonLabel = (fam === 'state' || fam === 'er');
  function tryOrder(a, b) {
    const re = new RegExp(
      '(^|[^\\w])(' + escForRegex(a) + NODE_SHAPE + ')([ \\t]*)' + edgeOp() +
      '(?:[ \\t]*\\|[^|]*\\|)?' +
      '([ \\t]*)(' + escForRegex(b) + ')(?![\\w])' +
      '([ \\t]*:[ \\t]*[^\\n]*)?'
    );
    const m = re.exec(code);
    if (!m) return false;
    const op = buildConnector(opts);
    const lbl = (opts.label || '').trim();
    // Encode real newlines as the Mermaid `\n` escape so multi-line labels
    // round-trip through the code. Wrap in quotes when the label contains
    // anything that needs quoting (newlines, |, etc.).
    const encoded = encodeMermaidLabel(lbl);
    const quoted = fam === 'er' ? erLabelNeedsQuotes(lbl) : labelNeedsQuotes(lbl);
    const formatted = quoted ? `"${encoded}"` : encoded;
    // Class relations carry no free-text label in Mermaid syntax.
    const allowPipe = !usesColonLabel && fam !== 'class';
    const pipe = (allowPipe && lbl) ? `|${formatted}|` : '';
    const tail = usesColonLabel
      ? (lbl ? ` : ${formatted}` : '')
      : (m[6] || '');           // keep any pre-existing trailing text untouched
    const replacement =
      `${m[1]}${m[2]}${m[3]}${op}${pipe}${m[4]}${m[5]}${tail}`;
    codeEl.value = code.slice(0, m.index) + replacement +
                   code.slice(m.index + m[0].length);
    scheduleRender();
    return true;
  }
  return tryOrder(source, target) || tryOrder(target, source);
}

// Reconnect one endpoint of an existing edge. `whichEnd` is 'source' or
// 'target' (relative to the code's written order). The operator and label are
// preserved; only the chosen endpoint id is swapped to newId.
export function reconnectEdge(source, target, whichEnd, newId) {
  const code = codeEl.value;
  function tryOrder(a, b, endIsB) {
    // Middle group keeps operator + optional |label|. A state/er ": label"
    // sits AFTER b and is intentionally left in place (it stays attached to
    // the edge regardless of which endpoint we move).
    const re = new RegExp(
      '(^|[^\\w])(' + escForRegex(a) + ')([ \\t]*' + edgeOp() +
      '(?:[ \\t]*\\|[^|]*\\|)?[ \\t]*)(' +
      escForRegex(b) + ')(?![\\w])'
    );
    const m = re.exec(code);
    if (!m) return false;
    const newFirst  = endIsB ? m[2] : newId;
    const newSecond = endIsB ? newId : m[4];
    const replacement = `${m[1]}${newFirst}${m[3]}${newSecond}`;
    codeEl.value = code.slice(0, m.index) + replacement +
                   code.slice(m.index + m[0].length);
    scheduleRender();
    return true;
  }
  if (tryOrder(source, target, whichEnd === 'target')) return true;
  return tryOrder(target, source, whichEnd === 'source');
}

// The label a flowchart node may be given where it is linked: A[Start] --> B
const NODE_SHAPE = '(?:(?:\\[(?:"[^"]*"|[^\\]"\\n])*\\]+|\\((?:"[^"]*"|[^)"\\n])*\\)+|' +
  '\\{(?:"[^"]*"|[^}"\\n])*\\}+|>(?:"[^"]*"|[^\\]"\\n])*\\]|@\\{(?:"[^"]*"|[^}"])*\\})(?::::\\w+)?)?';
export function readEdge(source, target) {
  const code = codeEl.value;
  const fam = diagramFamily();
  function probe(a, b) {
    // Operator (alternation), optional |label| before b, optional ": label"
    // after b (state/er style).
    const re = new RegExp(
      '(^|[^\\w])' + escForRegex(a) + NODE_SHAPE + '[ \\t]*(' + edgeOp() + ')' +
      '([ \\t]*\\|([^|]*)\\|)?' +
      '[ \\t]*' + escForRegex(b) + '(?![\\w])' +
      '([ \\t]*:[ \\t]*([^\\n]*))?'
    );
    const m = re.exec(code);
    if (!m) return null;
    const op = m[2];
    const pipeLabel = m[4];
    const colonLabel = m[6];
    const rawLabel = (pipeLabel != null ? pipeLabel
                    : colonLabel != null ? colonLabel : '').trim();
    // Strip surrounding "..." (used when the label contains \n or other
    // special chars) and decode the two-char `\n` escape back to a real
    // newline so the modal textarea pre-fills with multi-line text.
    const unquoted = rawLabel.replace(/^"([\s\S]*)"$/, '$1');
    const label = decodeMermaidLabel(unquoted);

    if (fam === 'class') {
      return { relation: parseClassRel(op),
               direction: op.startsWith('<') && op.endsWith('>') ? 'bi'
                          : op === '--' ? 'none' : 'start-end',
               label };
    }
    if (fam === 'er') {
      return { cardinality: parseErCard(op), label };
    }
    if (fam === 'state') {
      return { label };
    }
    // flowchart
    let direction = 'start-end';
    if (/^[<]/.test(op) && /[>]$/.test(op)) direction = 'bi';
    else if (!/[>xo]$/.test(op)) direction = 'none';
    let lineStyle = 'solid';
    if (op.includes('=')) lineStyle = 'thick';
    else if (op.includes('.')) lineStyle = 'dotted';
    let head = 'arrow';
    if (/o$/.test(op) || /^o/.test(op)) head = 'circle';
    else if (/x$/.test(op) || /^x/.test(op)) head = 'cross';
    return { direction, lineStyle, head, label };
  }
  const def = fam === 'class'
      ? { relation: 'association', direction: 'start-end', label: '' }
    : fam === 'er'
      ? { cardinality: 'one-many', label: '' }
    : fam === 'state'
      ? { label: '' }
      : { direction: 'start-end', lineStyle: 'solid', head: 'arrow', label: '' };
  return probe(source, target) || probe(target, source) || def;
}
