import { scheduleRender } from '../canvas/render';
import { appendCode } from './code';
import { escForRegex } from './nodes';
import { codeEl } from '../editor/dom';

// Member editing: ER entity attributes and class members (fields/methods).

// Find the `<id> { ... }` block for an entity/class. Returns indices of the
// brace body, or null if the id has no block (or no block yet).
export function findMemberBlock(id) {
  const code = codeEl.value;
  // `class Foo {`  or  `Foo {`  (ER entities are just `FOO {`)
  const re = new RegExp(
    '(^|\\n)([ \\t]*)(?:class[ \\t]+)?' + escForRegex(id) +
    '[ \\t]*\\{', 'm');
  const m = re.exec(code);
  if (!m) return null;
  const openIdx = code.indexOf('{', m.index);
  if (openIdx === -1) return null;
  // Match the closing brace (member blocks don't nest in Mermaid).
  let depth = 1, i = openIdx + 1;
  for (; i < code.length; i++) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}') { depth--; if (depth === 0) break; }
  }
  if (depth !== 0) return null;
  return { openIdx, closeIdx: i, indent: m[2] || '    ' };
}

// Parse the raw body lines of a member block into structured rows.
// fam='er'   -> { type, name }            (e.g. "string name PK")
// fam='class'-> { vis, name, kind }       (+name : Type  / +method() Ret)
export function parseMembers(id, fam) {
  const blk = findMemberBlock(id);
  if (!blk) return [];
  const body = codeEl.value.slice(blk.openIdx + 1, blk.closeIdx);
  const out = [];
  body.split('\n').forEach(raw => {
    const line = raw.trim();
    if (!line) return;
    if (fam === 'er') {
      // "TYPE name [PK|FK] [\"comment\"]"
      const mm = line.match(/^(\S+)\s+(\S+)(?:\s+(PK|FK|UK))?/);
      if (mm) out.push({ type: mm[1], name: mm[2], key: mm[3] || '' });
    } else {
      // class member: optional +/-/#/~ visibility, then signature.
      let vis = '';
      let rest = line;
      const vm = rest.match(/^([+\-#~])\s*/);
      if (vm) { vis = vm[1]; rest = rest.slice(vm[0].length); }
      // method?  name(args) ReturnType   |  field?  Type name  /  name : Type
      out.push({ vis, sig: rest });
    }
  });
  return out;
}

// Serialize rows back to body text and replace the block (creating one if
// the entity/class currently has none).
export function writeMembers(id, fam, rows) {
  const code = codeEl.value;
  const blk = findMemberBlock(id);
  const indent = (blk && blk.indent) ? blk.indent + '  ' : '        ';
  const lines = rows
    .map(r => {
      if (fam === 'er') {
        const t = (r.type || '').trim();
        const n = (r.name || '').trim();
        if (!t && !n) return null;
        const k = (r.key || '').trim();
        return `${indent}${t || 'string'} ${n || 'field'}${k ? ' ' + k : ''}`;
      } else {
        const v = (r.vis || '').trim();
        const s = (r.sig || '').trim();
        if (!s) return null;
        return `${indent}${v}${s}`;
      }
    })
    .filter(Boolean);
  const block = `{\n${lines.join('\n')}\n${(blk && blk.indent) || '    '}}`;

  if (blk) {
    codeEl.value = code.slice(0, blk.openIdx) + block +
                   code.slice(blk.closeIdx + 1);
    scheduleRender();
    return;
  }
  // No block yet: create one. For class use `class Id { }`, for ER `ID { }`.
  const t = (code.trim().split(/\s|\n/)[0] || '').toLowerCase();
  const decl = t.startsWith('classdiagram') ? `class ${id} ` : `${id} `;
  appendCode(`${decl}${block}`);
}
