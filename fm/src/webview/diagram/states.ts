import { $t } from '../i18n';
import { _vsxFlashStatus } from '../canvas/keyboardDelete';
import { scheduleRender } from '../canvas/render';
import { codeEl, outputEl } from '../editor/dom';
import { escForRegex } from './nodes';

// The block of a composite state, for appendCode: the line of its closing brace and the
// indentation. Null without one on a line of its own.
export function compositeState(id) {
  const lines = codeEl.value.split('\n');
  const head = new RegExp('^([ \\t]*)state[ \\t]+(?:"[^"]*"[ \\t]+as[ \\t]+)?' + escForRegex(id) + '[ \\t]*\\{[ \\t]*$');
  const start = lines.findIndex(line => head.test(line));
  if (start === -1) return null;
  for (let i = start, depth = 0; i < lines.length; i++) {
    if (/\{\s*$/.test(lines[i])) depth++;
    else if (/^\s*\}\s*$/.test(lines[i]) && --depth === 0) return { endLine: i, indent: head.exec(lines[start])[1] };
  }
  return null;
}

// ---- Transitions. Mermaid numbers them in the order of the code ("edge4"), notes included.
// Two states may have several transitions between them: `nth` tells which one, after the first.

const STATE = '(?:\\[\\*\\]|[^:\\n\\s\\-{]+)', CLASS = '(?::::\\w+)?';
const TRANSITION = new RegExp(`^(\\s*(${STATE})${CLASS}\\s*-->\\s*(${STATE})${CLASS})\\s*(?::(.*))?$`);

interface Transition { source: string; target: string; nth?: number; line: number; label: string }

// The transitions by their number: null for a note.
function transitions(): Transition[] {
  const lines = codeEl.value.split('\n');
  const found: Transition[] = [];
  let until: RegExp = null;   // what ends the lines being skipped
  lines.forEach((text, line) => {
    if (until) {
      if (until.test(text)) until = null;
      return;
    }
    if (line === 0 && /^\s*---\s*$/.test(text)) until = /^\s*---\s*$/;   // title block
    else if (/^\s*accDescr\s*\{[^}]*$/i.test(text)) until = /\}/;
    else if (/^\s*note\s+(left|right)\s+of\b/i.test(text)) {
      found.push(null);
      if (!text.includes(':')) until = /\bend note\b/i;
    } else if (!/^\s*(%%|#)/.test(text)) {
      const m = TRANSITION.exec(text);
      if (!m) return;
      const [, , source, target, label = ''] = m;
      const nth = found.filter(t => t && t.source === source && t.target === target).length;
      found.push({ source, target, ...(nth && { nth }), line, label: label.trim() });
    }
  });
  return found;
}

const sameTransition = (key) => (t: Transition) =>
  t && t.source === key.source && t.target === key.target && t.nth === key.nth;

// The transition whose line or label holds this element.
export function transitionFromElement(el) {
  const part = el && el.closest && el.closest('path.transition, g.edgeLabel');
  if (!part || !outputEl.contains(part)) return null;
  const id = part.dataset.id || part.querySelector('[data-id]')?.dataset.id || '';
  const number = /^edge(\d+)$/.exec(id);
  // The line from a state to itself is drawn in three parts, named after the state.
  const loop = /^(.+)-cyclic-special-(?:1|mid|2)$/.exec(id);
  const all = transitions();
  const t = number ? all[Number(number[1])] : loop && all.find(sameTransition({ source: loop[1], target: loop[1] }));
  return t ? { source: t.source, target: t.target, ...(t.nth && { nth: t.nth }) } : null;
}

// The label ends with the line. What would end it before is written as Mermaid's "#59;" codes.
const encodeLabel = (text: string) => text.trim()
  .replace(/[#;]|:(?=[:;]|$)/g, c => `#${c.charCodeAt(0)};`).replace(/\r\n?|\n/g, '<br/>');
const decodeLabel = (text: string) => text.replace(/<br\s*\/?>/gi, '\n')
  .replace(/#(\d+);/g, (_, n) => String.fromCharCode(n));

// See describeItem. Of a transition, only the label can be changed.
export function describeTransition(key) {
  const find = () => transitions().find(sameTransition(key));
  const t = find();
  const current = t ? decodeLabel(t.label) : '';
  const name = `${key.source}→${key.target}`;
  const notFound = $t('status.edgeNotFound', { source: key.source, target: key.target });
  const change = (edit: (lines: string[], at: Transition) => void) => {
    const at = find();
    if (!at) return false;
    const lines = codeEl.value.split('\n');
    edit(lines, at);
    codeEl.value = lines.join('\n');
    scheduleRender();
    return true;
  };
  return {
    title: $t('items.edge.edit') + `  ${key.source} → ${key.target}`,
    fields: [{ name: 'label', kind: 'text', args: [$t('fields.label'), current] }],
    deleteLabel: $t('items.edge.delete'),
    apply: (values) => {
      const label = (values.label || '').trim();
      if (label !== current && !change((lines, at) => {
        lines[at.line] = TRANSITION.exec(lines[at.line])[1] + (label && ` : ${encodeLabel(label)}`);
      })) _vsxFlashStatus(notFound);
      return key;
    },
    remove: () => {
      _vsxFlashStatus(change((lines, at) => lines.splice(at.line, 1))
        ? $t('items.edge.removed', { name }) : notFound);
    },
  };
}
