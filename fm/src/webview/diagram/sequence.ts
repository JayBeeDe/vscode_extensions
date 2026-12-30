import { $t } from '../i18n';
import { _vsxFlashStatus } from '../canvas/keyboardDelete';
import { scheduleRender } from '../canvas/render';
import { codeEl, outputEl } from '../editor/dom';
import { escForRegex, sanitizeId } from './nodes';

// ---- Sequence diagrams. A participant is a name in the code, which may hold spaces, and
// may be shown under another one: "participant Web as Webview". The same name may also be
// a word of a message, so it is only looked for where the code names a participant.

// Mermaid gives that name to the shape at the top, to the line, and to most shapes at the
// bottom, whose text is beside them.
const TOP = '[data-et="participant"][data-id]';
export const PARTICIPANT_PARTS = `${TOP}, .actor-line[data-id], .actor-bottom[name]`;

function participants(): string[] {
  return [...outputEl.querySelectorAll(TOP)].map(el => el.getAttribute('data-id'));
}

// The participant whose shape or line holds this element.
export function participantFromElement(el) {
  if (!el || !el.closest) return null;
  const part = el.closest(PARTICIPANT_PARTS) ||
    el.closest('text.actor')?.parentElement.querySelector(':scope > .actor-bottom[name]');
  return part && outputEl.contains(part)
    ? { el: part, id: part.getAttribute('data-id') || part.getAttribute('name') } : null;
}

export function participantElement(id) {
  return [...outputEl.querySelectorAll(TOP)].find(el => el.getAttribute('data-id') === id) || null;
}

const DECLARATION = /^(\s*(?:create\s+)?(?:participant|actor)\s+)([^<>:\n,;@]+?)(\s*@\{.*?\})?(?:\s+as\s+(.*?))?(\s*)$/i;
const ARROW = '(?:\\(\\))?(?:<<--?>>|--?>>|--?>|--?x|--?\\)|--?\\|[\\\\/]|--?\\\\\\\\|--?//|[\\\\/]\\|--?|//--?|\\\\\\\\--?)(?:\\(\\))?';

// The line with each participant it names given by `name(id)`, the rest unchanged.
function mapParticipants(line: string, ids: string[], name: (id: string) => string): string {
  const declared = DECLARATION.exec(line);
  if (declared && ids.includes(declared[2])) {
    return declared[1] + name(declared[2]) + line.slice(declared[1].length + declared[2].length);
  }
  const id = '(' + [...ids].sort((a, b) => b.length - a.length).map(escForRegex).join('|') + ')';
  let m = new RegExp(`^(\\s*)${id}(\\s*${ARROW}\\s*[+-]?\\s*)${id}(?=\\s*(?::|$))`, 'i').exec(line);
  if (m) return m[1] + name(m[2]) + m[3] + name(m[4]) + line.slice(m[0].length);
  m = /^(\s*note\s+(?:over|left of|right of)\s+)([^:]+)(?=:)/i.exec(line);
  if (m) {
    return m[1] + m[2].split(',').map(part => part.replace(/\S(?:.*\S)?/, p => ids.includes(p) ? name(p) : p))
      .join(',') + line.slice(m[0].length);
  }
  m = new RegExp(`^(\\s*(?:activate|deactivate|destroy|links?|properties|details)\\s+)${id}(?=\\s*(?::|$))`, 'i').exec(line);
  return m ? m[1] + name(m[2]) + line.slice(m[0].length) : line;
}

function idsIn(line: string, ids: string[]): string[] {
  const found = [];
  mapParticipants(line, ids, id => { found.push(id); return id; });
  return found;
}

// What would end a name is written as Mermaid's "#59;" codes.
const encodeName = (text: string) => text.trim()
  .replace(/[#;]|%(?=%)/g, c => `#${c.charCodeAt(0)};`).replace(/\r\n?|\n/g, '<br/>');
const decodeName = (text: string) => text.trim().replace(/<br\s*\/?>/gi, '\n')
  .replace(/#(\d+);/g, (_, n) => String.fromCharCode(n));

// The name shown for a participant.
function shownName(id: string): string {
  for (const line of codeEl.value.split('\n')) {
    const m = DECLARATION.exec(line);
    if (!m || m[2] !== id) continue;
    if (m[4]) return decodeName(m[4]);
    const alias = /["']?alias["']?\s*:\s*(?:"([^"]*)"|'([^']*)')/.exec(m[3] || '');
    if (alias) return alias[1] ?? alias[2];
  }
  return id;
}

// Show a participant under another name. Its name in the code stays, so that messages are
// left alone, unless it holds spaces: Mermaid has no "as" after such a name.
function renameParticipant(id: string, label: string): string {
  const ids = participants();
  let lines = codeEl.value.split('\n');
  let to = id;
  if (/\s/.test(id)) {
    const base = sanitizeId(id);
    to = base;
    for (let n = 2; ids.includes(to); n++) to = base + n;
    lines = lines.map(line => mapParticipants(line, ids, p => p === id ? to : p));
    ids[ids.indexOf(id)] = to;
  }
  const name = encodeName(label);
  const at = lines.findIndex(line => DECLARATION.exec(line)?.[2] === to);
  if (at !== -1) {
    const [, head, , config = '', , end] = DECLARATION.exec(lines[at]);
    lines[at] = head + to + config + (name === to && !config ? '' : ` as ${name}`) + end;
  } else {
    // Only named by a message or a note: declared just before, after those that this line
    // names first, for the same order in the drawing.
    const first = lines.findIndex(line => idsIn(line, ids).includes(to));
    if (first === -1) return id;
    const known = new Set(lines.slice(0, first).flatMap(line => idsIn(line, ids)));
    const named = idsIn(lines[first], ids);
    const indent = /^\s*/.exec(lines[first])[0];
    lines.splice(first, 0, ...named.slice(0, named.indexOf(to)).filter(p => !known.has(p))
      .map(p => `${indent}participant ${p}`), `${indent}participant ${to} as ${name}`);
  }
  codeEl.value = lines.join('\n');
  scheduleRender();
  return to;
}

// The activation that a line starts (1) or ends (-1): "activate Web", "A->>+Web: open".
function activation(line: string, ids: string[]) {
  const at = idsIn(line, ids);
  const word = /^\s*(activate|deactivate)\b/i.exec(line);
  if (word && at.length === 1) return { id: at[0], by: word[1].toLowerCase() === 'activate' ? 1 : -1 };
  const sign = at.length === 2 && new RegExp(`^\\s*${escForRegex(at[0])}\\s*${ARROW}\\s*([+-])`, 'i').exec(line);
  return sign ? (sign[1] === '+' ? { id: at[1], by: 1 } : { id: at[0], by: -1 }) : null;
}

// The lines, without ending an activation that is not open: Mermaid refuses it.
function withoutLostDeactivations(lines: string[], ids: string[]): string[] {
  const active = new Map<string, number>();
  return lines.flatMap(line => {
    const a = activation(line, ids);
    if (!a) return [line];
    const count = active.get(a.id) || 0;
    if (count + a.by >= 0) {
      active.set(a.id, count + a.by);
      return [line];
    }
    return /^\s*deactivate\b/i.test(line) ? []
      : [line.replace(new RegExp(`^(\\s*${escForRegex(a.id)}\\s*${ARROW}\\s*)-`, 'i'), '$1')];
  });
}

// A message to add at the end of the code. One that ends an activation of its sender is
// written as a plain one when there is none to end.
export function newMessage(statement: string): string {
  const ids = participants();
  const lines = codeEl.value.split('\n');
  return withoutLostDeactivations([...lines, statement], ids).at(-1);
}

function deleteParticipant(id: string) {
  const ids = participants();
  const lines = codeEl.value.split('\n').filter(line => !idsIn(line, ids).includes(id));
  codeEl.value = withoutLostDeactivations(lines, ids).join('\n');
  scheduleRender();
}

// See describeItem. A participant has no colors: Mermaid has no "style" lines there.
export function describeParticipant(key) {
  const current = shownName(key.id);
  return {
    title: $t('items.node.edit'),
    fields: [{ name: 'name', kind: 'text', args: [$t('fields.name'), current] }],
    deleteLabel: $t('items.node.delete'),
    apply: (values) => {
      const name = values.name.trim();
      return name && name !== current ? { type: 'node', id: renameParticipant(key.id, name) } : key;
    },
    remove: () => {
      deleteParticipant(key.id);
      _vsxFlashStatus($t('items.node.removed', { name: current }));
    },
  };
}
