import { scheduleRender } from '../canvas/render';
import { appendCode, diagramFamily } from './code';
import { findMemberBlock } from './members';
import { codeEl } from '../editor/dom';

// Double-click to rename a node, label an edge, or rename a subgraph.
export function escForRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

// Turn arbitrary display text into a safe Mermaid id: trim, drop every
// non-alphanumeric character, and avoid a leading digit.
export function sanitizeId(text) {
  let id = String(text).trim().replace(/[^A-Za-z0-9]/g, '');
  if (!id) id = 'N' + Math.random().toString(36).slice(2, 6);
  if (/^[0-9]/.test(id)) id = 'N' + id;
  return id;
}

// Is `id` present anywhere in the code as a standalone token?
function tokenUsed(id) {
  return new RegExp('(^|[^\\w])' + escForRegex(id) + '(?![\\w])').test(codeEl.value);
}

// Ensure a freshly derived id doesn't collide with a *different* element.
export function uniqueElementId(base, currentId) {
  if (base === currentId) return base;
  if (!tokenUsed(base)) return base;
  let n = 2;
  while (tokenUsed(base + n)) n++;
  return base + n;
}

// Rename every standalone occurrence of oldId to newId (declarations, edge
// endpoints, subgraph headers, subgraph references).
export function renameTokenEverywhere(oldId, newId) {
  if (oldId === newId) return;
  const re = new RegExp('(^|[^\\w])(' + escForRegex(oldId) + ')(?![\\w])', 'g');
  codeEl.value = codeEl.value.replace(re, (full, pre) => pre + newId);
}

// Encode a label as it should appear inside a Mermaid token: real newlines
// are written as the two-character escape `\n` (which Mermaid renders as a
// line break inside quoted labels). Internal double-quotes are folded to
// single quotes to avoid prematurely terminating the quoted form.
export function encodeMermaidLabel(text) {
  return String(text)
    .replace(/\r\n?/g, '\n')   // normalise CRLF / CR → LF first
    .replace(/"/g, "'")
    .replace(/\n/g, '\\n');
}

// Inverse of encodeMermaidLabel: turn the literal `\n` back into a real
// newline so the textarea pre-fills with the multi-line label intact.
export function decodeMermaidLabel(text) {
  return String(text).replace(/\\n/g, '\n');
}

// True if `text` (after trim) contains characters that require the quoted
// label form (newlines or characters Mermaid would otherwise treat as
// shape delimiters / operators).
export function labelNeedsQuotes(text) {
  return /[\n\\"\[\](){}|<>]/.test(String(text));
}

// Quote a label safely for use inside a shape. Always wraps in `"..."`
// (Mermaid is happy with quoted simple labels too) so multi-line labels
// containing `\n` always parse correctly.
export function quoteLabel(text) {
  return '"' + encodeMermaidLabel(String(text).trim()) + '"';
}

// How a flowchart node is written after its id: what opens its text, and what may
// close it. Longest first.
const NODE_BRACKETS = [
  ['(((', ')))'], ['((', '))'], ['([', '])'], ['(-', '-)'], ['(', ')'],
  ['[[', ']]'], ['[(', ')]'], ['[/', '/]', '\\]'], ['[\\', '\\]', '/]'], ['[', ']'],
  ['{{', '}}'], ['{', '}'], ['>', ']'],
];

// The text of a node in the code: { from, to, text, write }, where write(label)
// is what to put there instead. Null when the node is only an id.
function findNodeText(id) {
  const code = codeEl.value;
  const starts = (next) => Array.from(
    code.matchAll(new RegExp('(?:^|[^\\w])' + escForRegex(id) + '(?=' + next + ')', 'g')),
    m => m.index + m[0].length);

  // id[text], id["text"], id["`text`"]
  for (let at of starts('[ \\t]*[\\[({]|>')) {
    while (/[ \t]/.test(code[at])) at++;
    for (const [open, ...closes] of NODE_BRACKETS) {
      if (!code.startsWith(open, at)) continue;
      const from = at + open.length;
      const quoted = /"([^"]*)"[ \t]*/y;
      quoted.lastIndex = from;
      const q = quoted.exec(code);
      if (q) {
        if (!closes.some(c => code.startsWith(c, quoted.lastIndex))) continue;
        const md = /^`([\s\S]*)`$/.exec(q[1]);
        return {
          from, to: quoted.lastIndex,
          text: md ? md[1] : decodeMermaidLabel(q[1]),
          write: md ? (label) => '"`' + label.trim().replace(/["`]/g, "'") + '`"' : quoteLabel,
        };
      }
      const to = Math.min(...closes.map(c => code.indexOf(c, from)).filter(n => n !== -1));
      if (to === Infinity) continue;
      const text = code.slice(from, to);
      if (text.includes(closes[0].slice(-1))) continue;   // closed before, by another shape
      return { from, to, text: decodeMermaidLabel(text), write: quoteLabel };
    }
  }

  // id@{ shape: doc, label: "text" }, where the label may be missing: YAML
  const yaml = (label) => JSON.stringify(label.trim().replace(/"/g, "'"));
  for (const at of starts('@\\{')) {
    const props = /@\{((?:"[^"]*"|[^}"])*)\}/y;
    props.lastIndex = at;
    const m = props.exec(code);
    if (!m) continue;
    const label = /(?:^|[\s,])label[ \t]*:[ \t]*("[^"]*"|'[^']*'|[^,\n]*[^,\s])/.exec(m[1]);
    if (label) {
      const to = at + 2 + label.index + label[0].length;
      let text = label[1].replace(/^'([\s\S]*)'$/, '$1');
      if (text[0] === '"') {
        try { text = JSON.parse(text.replace(/\n/g, '\\n')); } catch { text = text.slice(1, -1); }
      }
      return { from: to - label[1].length, to, text, write: yaml };
    }
    const first = at + 2 + /^\s*/.exec(m[1])[0].length;
    const lines = /^\s*?\n([ \t]*)/.exec(m[1]);
    return {
      from: first, to: first, text: null,
      write: (l) => `label: ${yaml(l)}` + (lines ? '\n' + lines[1] : m[1].trim() ? ', ' : ' '),
    };
  }
  return null;
}

// The label of a node in the code, with its line breaks, or null without one.
export function getNodeLabelFromCode(id) {
  const found = findNodeText(id);
  return found && found.text;
}

// Set (or insert) the label of the node declaration for `id`.
function setNodeLabel(id, label) {
  const found = findNodeText(id);
  if (found) {
    const code = codeEl.value;
    codeEl.value = code.slice(0, found.from) + found.write(label) + code.slice(found.to);
    scheduleRender();
    return;
  }
  // No flowchart-style shape declaration found. Emit a declaration in the
  // grammar of the current diagram so we don't corrupt non-flowchart code.
  const t = (codeEl.value.trim().split(/\s|\n/)[0] || '').toLowerCase();
  if (t.startsWith('classdiagram')) {
    appendCode(`class ${id}["${encodeMermaidLabel(label)}"]`);
  } else if (t.startsWith('statediagram')) {
    const enc = encodeMermaidLabel(label);
    appendCode(`${id} : ${labelNeedsQuotes(label) ? `"${enc}"` : enc}`);
  } else if (t.startsWith('erdiagram')) {
    // ER entities can't carry a free-text label; leave the id as-is.
    scheduleRender();
  } else {
    appendCode(`${id}[${quoteLabel(label)}]`);   // flowchart default
  }
}

// Rename a node. For flowchart the id and visible label are separate, so we
// derive a new id AND update the `Id[label]` declaration. For class / ER /
// state the identity *is* the id (there's no separate label-in-brackets
// syntax), so we only rename the token everywhere and must NOT touch the
// `{ ... }` member block — doing so corrupts it into `Name"Name"`.
export function renameNode(oldId, newLabel, precomputedId) {
  const label = String(newLabel).trim();
  if (!label) return;
  const fam = diagramFamily();
  const newId = precomputedId || uniqueElementId(sanitizeId(label), oldId);
  if (fam === 'class' || fam === 'er' || fam === 'state') {
    if (newId !== oldId) renameTokenEverywhere(oldId, newId);
    scheduleRender();
    return;
  }
  renameTokenEverywhere(oldId, newId);
  setNodeLabel(newId, label);
}

// Delete a node and every line that mentions it. For class/ER nodes that
// have a `{ ... }` member block, drop the whole block first; then strip any
// remaining line that uses the id as a standalone identifier (which catches
// declarations, edges, styles, and member references in other diagrams).
export function deleteNode(id) {
  if (!id) return false;
  if (typeof findMemberBlock === 'function') {
    const blk = findMemberBlock(id);
    if (blk) {
      const code = codeEl.value;
      let lineStart = blk.openIdx;
      while (lineStart > 0 && code[lineStart - 1] !== '\n') lineStart--;
      let lineEnd = blk.closeIdx + 1;
      while (lineEnd < code.length && code[lineEnd] !== '\n') lineEnd++;
      if (lineEnd < code.length) lineEnd++;
      codeEl.value = code.slice(0, lineStart) + code.slice(lineEnd);
    }
  }
  const idRe = new RegExp('(^|[^\\w])' + escForRegex(id) + '(?![\\w])');
  // Always keep the first line (diagram header like `flowchart TD`) — the
  // header can contain the id only by coincidence (e.g. a node named `TD`).
  const lines = codeEl.value.split('\n');
  const kept = lines.filter((line, i) => i === 0 || !idRe.test(line));
  codeEl.value = kept.join('\n');
  scheduleRender();
  return true;
}
