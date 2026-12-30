import { scheduleRender } from '../canvas/render';
import { escForRegex } from './nodes';
import { codeEl, typeSelect } from '../editor/dom';

// Style directives for nodes / subgraphs: `style <id> fill:#..,stroke:#..,..`
// Existing style lines are parsed and merged so repeated edits stay idempotent.
function borderDash(type) {
  if (type === 'dashed') return '6 4';
  if (type === 'dotted') return '2 3';
  return '0'; // solid
}
// The border line set by an element's own `style` line: a type above,
// 'default' when it sets none, or 'custom' for one written by hand.
export function borderTypeOf(style) {
  const value = (k) => (style[k] || '').replace(/;$/, '').trim().replace(/\s+/g, ' ');
  const dash = value('stroke-dasharray');
  if (!dash) return value('stroke-width') ? 'custom' : 'default';
  return ['solid', 'dashed', 'dotted'].find(t => borderDash(t) === dash) || 'custom';
}

export function applyElementStyle(id, opts) {
  const props = {};
  if (opts.fill) props['fill'] = opts.fill;
  if (opts.stroke) props['stroke'] = opts.stroke;
  const resetBorder = opts.borderType === 'default';
  if (opts.borderType && !resetBorder) {
    props['stroke-width'] = '2px';
    props['stroke-dasharray'] = borderDash(opts.borderType);
  }
  const keys = Object.keys(props);
  if (keys.length === 0 && !resetBorder) return;

  const lines = codeEl.value.split('\n');
  const styleRe = new RegExp('^(\\s*)style\\s+' + escForRegex(id) + '\\b');
  let found = -1, indent = '    ';
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(styleRe);
    if (m) { found = i; indent = m[1]; break; }
  }
  const map: any = {};
  if (found >= 0) {
    const existing = lines[found].replace(styleRe, '').trim();
    existing.split(',').forEach(p => {
      const idx = p.indexOf(':');
      if (idx > 0) map[p.slice(0, idx).trim()] = p.slice(idx + 1).trim();
    });
  }
  if (resetBorder) {
    delete map['stroke-width'];
    delete map['stroke-dasharray'];
  }
  keys.forEach(k => { map[k] = props[k]; });
  let names = Object.keys(map);
  if (typeSelect.value === 'class') {
    // Mermaid rejects a class's style that starts with a hyphenated property:
    // put another one first, or else an opacity that changes nothing.
    const plain = names.filter(k => !k.includes('-'));
    const hyphenated = names.filter(k => k.includes('-'));
    if (hyphenated.length && !plain.length) { map.opacity = '1'; plain.push('opacity'); }
    if (!hyphenated.length && plain.join() === 'opacity' && map.opacity === '1') plain.pop();
    names = [...plain, ...hyphenated];
  }
  const merged = names.map(k => `${k}:${map[k]}`).join(',');
  if (!merged) {
    if (found < 0) return;
    lines.splice(found, 1);
  } else if (found >= 0) lines[found] = `${indent}style ${id} ${merged}`;
  else lines.push(`    style ${id} ${merged}`);
  codeEl.value = lines.join('\n');
  scheduleRender();
}

export function readElementStyle(id) {
  const m = codeEl.value.match(
    new RegExp('^\\s*style\\s+' + escForRegex(id) + '\\s+(.+)$', 'm'));
  const out = {};
  if (m) m[1].split(',').forEach(p => {
    const i = p.indexOf(':');
    if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim();
  });
  return out;
}

function dashToType(d) {
  if (!d || d === '0') return 'solid';
  const nums = d.split(/[ ,]+/).map(Number);
  return (nums[0] <= 3) ? 'dotted' : 'dashed';
}
