import { translate } from '../i18n';

// Mermaid parses the code without its title block, directives and comments, so
// the lines it reports are those of the shortened text. Shorten the code the
// same way (preprocessDiagram in Mermaid 11), keeping where each character was.
function strippedForParsing(code) {
  let text = code;
  let from = Array.from({ length: code.length }, (_, i) => i);
  const cut = (re) => {
    const kept = [];
    let out = '', last = 0;
    const keepTo = (end) => {
      out += text.slice(last, end);
      for (let i = last; i < end; i++) kept.push(from[i]);
    };
    for (const m of text.matchAll(re)) { keepTo(m.index); last = m.index + m[0].length; }
    keepTo(text.length);
    text = out; from = kept;
  };
  cut(/^-{3}\s*[\n\r](?:.*?)[\n\r]-{3}\s*[\n\r]+/gs);
  cut(/%{2}{\s*(?:(\w+)\s*:|(\w+))\s*(?:(\w+)|((?:(?!}%{2}).|\r?\n)*))?\s*(?:}%{2})?/gi);
  cut(/^\s*%%(?!{)[^\n]+\n?/gm);
  const blank = text.length - text.trimStart().length;
  return { text: text.slice(blank), from: from.slice(blank) };
}

// What VS Code's Problems tab shows for an error thrown by Mermaid:
// { line, message, detail }, `line` counting from 1, or null when Mermaid does
// not say where the error is.
export function describeSyntaxError(err, code) {
  let detail = (err && err.message) ? String(err.message) : String(err);
  const hash = (err && err.hash) || {};
  const lines = code.split('\n');
  const lineAt = (offset) => code.slice(0, offset).split('\n').length;
  const quote = (s) => '"' + (s.length > 40 ? s.slice(0, 40) + '…' : s) + '"';
  const { text, from } = strippedForParsing(code);
  let line = null;
  let message = detail.split('\n')[0].trim();

  const at = /^(?:Parsing failed:\s*)?(Parse|Lexical|Lexer) error on line (\d+)/.exec(detail);
  if (!code.trim()) {
    message = translate('syntax.empty');
  } else if (err && err.name === 'UnknownDiagramError') {
    const first = text.trim().split(/\s/)[0];
    message = first ? translate('syntax.unknownType', { text: quote(first) }) : translate('syntax.empty');
    line = first ? lineAt(from[0]) : null;
  } else if (err && err.mark && Number.isInteger(err.mark.line)) {
    // The YAML of the title block, whose text starts below the first "---".
    const open = /^-{3}\s*[\n\r]/.exec(code);
    line = err.mark.line + lineAt(open ? open[0].length : 0);
    message = translate('syntax.titleBlock', { error: message.replace(/\s*\(\d+:\d+\)$/, '') });
  } else if (at) {
    let start = 0;
    for (let n = 1; n < Number(at[2]) && start !== -1; n++) {
      const eol = text.indexOf('\n', start);
      start = eol === -1 ? -1 : eol + 1;
    }
    line = start !== -1 && start < from.length ? lineAt(from[start]) : lines.length;
    // An unfinished last line is reported past the end of the code.
    while (line > 1 && !lines[line - 1].trim()) line--;

    const langium = /unexpected character: ->([\s\S]+?)<-|but found `([\s\S]*?)`/.exec(detail);
    const found = langium ? (langium[1] || langium[2] || '') : hash.text;
    if (at[1] === 'Lexical') message = translate('syntax.unrecognized');
    else if (found && found.trim()) message = translate('syntax.unexpected', { text: quote(found.trim()) });
    else if (found || langium || hash.text !== undefined) message = translate('syntax.unexpectedEnd');
    else message = translate('syntax.error');
    detail = detail.replace(/(error on line )\d+/, (_, start) => start + line);
  } else if (hash.text && hash.text.trim().length > 2) {
    // Well-formed but meaningless, such as a checkout of an unknown branch.
    const hits = lines.flatMap((l, i) => l.includes(hash.text.trim()) ? [i + 1] : []);
    if (hits.length === 1) line = hits[0];
  }
  return { line, message, detail };
}
