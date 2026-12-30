import { $t } from '../i18n';
import { _vsxFlashStatus } from '../canvas/keyboardDelete';
import { scheduleRender } from '../canvas/render';
import { codeEl, outputEl } from '../editor/dom';

// ---- Mind maps. A topic is only its text and its indentation, and the same text
// may be there twice: its id is its rank in the code, as in Mermaid ("m1-node_7").

// The topics in the order of the code, read as Mermaid's lexer does:
// { start, end, level, textStart, textEnd, shaped, quoted }. `end` includes the
// icon and the class of the topic. Null when some of it is not understood.
function mindmapTopics() {
  const code = codeEl.value;
  const head = /^(?:[ \t]*---[ \t]*\n[\s\S]*?\n[ \t]*---[ \t]*\n)?(?:\s*%%.*)*\s*mindmap\b/i.exec(code);
  if (!head) return null;
  const topics = [];
  let at = head[0].length, level = 0;
  const eat = (re) => {
    const m = new RegExp(re.source, 'iy');
    m.lastIndex = at;
    const hit = m.exec(code);
    if (hit) at = m.lastIndex;
    return hit;
  };
  while (at < code.length) {
    if (eat(/\s*%%.*/)) continue;
    if (eat(/:::.*|::icon\([^)]*\)/)) {
      if (topics.length) topics[topics.length - 1].end = at;
      continue;
    }
    if (eat(/\s+\n|\n+/)) { level = 0; continue; }
    const spaces = eat(/\s+/);
    if (spaces) { level = spaces[0].length; continue; }
    const start = at, id = eat(/[^([\n){}]+/);
    let textStart = start, textEnd = at, quoted = false;
    const shaped = !!eat(/-\)|\(-|\)\)|\)|\(\(|\{\{|\(|\[/);
    if (shaped) {
      const quote = eat(/"`|"/);
      quoted = !!quote;
      textStart = at;
      eat(!quote ? /[^)\](}]+/ : quote[0] === '"' ? /[^"]+/ : /[^`"]+/);
      textEnd = at;
      if (quote && !eat(quote[0] === '"' ? /"/ : /`"/)) return null;
      if (!eat(/\)\)|\)|\]|\}\}|\(-|-\)|\(\(|\(/)) return null;
    } else if (!id) {
      return null;
    }
    topics.push({ start, end: at, level, textStart, textEnd, shaped, quoted });
  }
  return topics;
}

// The topic that holds this element, if the drawing is the one of the code.
export function topicFromElement(el) {
  const g = el && el.closest && el.closest('g.mindmap-node');
  const rank = g && outputEl.contains(g) && /node_(\d+)$/.exec(g.id);
  if (!rank) return null;
  const topics = mindmapTopics();
  return topics && topics.length === outputEl.querySelectorAll('g.mindmap-node').length
    ? { el: g, id: rank[1] } : null;
}

// Characters that would end the text are written as Mermaid's "#40;" codes.
const charCode = (c) => `#${c.charCodeAt(0)};`;
function encodeTopic(text, topic) {
  let out = text.replace(/#(?=\w+;)/g, charCode);
  if (topic.quoted) out = out.replace(/["`]/g, charCode);
  else {
    // At its start, some text would be read as a shape, a comment, a class or the header.
    out = out.replace(/[()[\]{}]/g, charCode).replace(
      topic.shaped ? /^-|"/g : /^(?:%(?=%)|:(?=::)|m(?=indmap\b))/i, charCode);
  }
  return out.replace(/\r\n?|\n/g, '<br/>');
}
function decodeTopic(text) {
  return text.trim().replace(/<br\s*\/?>/gi, '\n').replace(/#quot;/g, '"')
    .replace(/#(\d+);/g, (_, n) => String.fromCharCode(n));
}

// See describeItem. A topic has no colors: Mermaid has no "style" lines there.
export function describeTopic(key) {
  const rank = Number(key.id);
  const topics = mindmapTopics() || [];
  const topic = topics[rank];
  const current = topic ? decodeTopic(codeEl.value.slice(topic.textStart, topic.textEnd)) : '';
  // Its branch: the topics that follow it with a larger indentation.
  let last = rank;
  while (topics[last + 1] && topics[last + 1].level > topics[rank].level) last++;
  return {
    title: $t('items.node.edit'),
    fields: [{ name: 'name', kind: 'text', args: [$t('fields.name'), current] }],
    deleteLabel: !topic || rank === 0 ? '' : last > rank ? $t('items.node.deleteBranch') : $t('items.node.delete'),
    apply: (values) => {
      const name = values.name.trim(), t = (mindmapTopics() || [])[rank];
      if (t && name && name !== current) {
        const code = codeEl.value;
        codeEl.value = code.slice(0, t.textStart) + encodeTopic(name, t) + code.slice(t.textEnd);
        scheduleRender();
      }
      return key;
    },
    remove: !topic || rank === 0 ? null : () => {
      const code = codeEl.value;
      const from = code.lastIndexOf('\n', topic.start) + 1;
      const to = code.indexOf('\n', topics[last].end);
      codeEl.value = code.slice(0, from) + (to === -1 ? '' : code.slice(to + 1));
      scheduleRender();
      _vsxFlashStatus($t('status.removed', { name: current }));
    },
  };
}
