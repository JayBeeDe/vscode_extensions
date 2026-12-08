import {HTML_BLOCK_TAGS, htmlBlockLines, mapTextLines, outsideInlineCode, tableLines} from "./lintFormat";

/**
 * Inline HTML that Lute mangles, kept whole by wrapping its renderers (as luteRoundTrip.ts does),
 * so that every conversion keeps it: loading, a mode switch, the re-rendering of a block being
 * typed, a save, a copy.
 *
 * Lute reads inline HTML tag by tag and pairs each opening tag with a closing one. It loses:
 * - an entity inside the HTML (`<code>a &lt; b</code>`): dropped, shown and saved as `a  b`;
 * - block HTML in a table cell (`<ul><li>one</li></ul>`, `<details>`, `<p>`, `<div>`): its tags
 *   paired wrongly, shown in pieces and saved as an empty cell.
 *
 * Such a run of HTML, from an opening tag to its closing one, is put out of Lute's reach before it
 * reads the Markdown (a placeholder it keeps as text) and given back in its output as one read-only
 * HTML node holding the run's source: shown as the HTML says, and written as it is.
 */

/** Marks the HTML nodes made here: their source is the run of HTML, written back as it is */
export const KEPT_HTML_ATTRIBUTE = "data-html-kept";

const PLACEHOLDER_RE = /(\d+)/g;
const placeholder = (index: number) => `${index}`;

const TAG_RE = /<(\/?)([a-z][a-z0-9-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*?(\/?)>/gi;
const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const ENTITY_RE = /&(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);/i;
const BLOCK_TAG_RE = new RegExp(`</?(?:${HTML_BLOCK_TAGS})(?:\\s|/?>)`, "i");

/** The runs of `text` from an opening tag to its closing one (same name, nesting counted) */
const htmlRuns = (text: string) => {
    const runs: Array<{ start: number, end: number }> = [];
    const opening = new RegExp(TAG_RE.source, "gi");
    let open: RegExpExecArray | null;
    while ((open = opening.exec(text))) {
        const name = open[2].toLowerCase();
        if (open[1] || open[3] || VOID_TAGS.has(name)) {
            continue;
        }
        const closing = new RegExp(TAG_RE.source, "gi");
        closing.lastIndex = opening.lastIndex;
        let depth = 1;
        let tag: RegExpExecArray | null;
        while (depth && (tag = closing.exec(text))) {
            if (tag[2].toLowerCase() === name && !tag[3]) {
                depth += tag[1] ? -1 : 1;
            }
        }
        // no closing tag: left to Lute
        if (depth) {
            continue;
        }
        runs.push({start: open.index, end: closing.lastIndex});
        opening.lastIndex = closing.lastIndex;
    }
    return runs;
};

/** Whether Lute would mangle this run: an entity in it, or block HTML in a table cell */
const needsKeeping = (run: string, tableRow: boolean) =>
    ENTITY_RE.test(run) || (tableRow && BLOCK_TAG_RE.test(run) && !run.includes("|"));

/** `markdown` with the runs Lute would mangle replaced by placeholders, and their sources */
const protect = (markdown: string) => {
    const sources: string[] = [];
    if (!markdown.includes("<")) {
        return {markdown, sources};
    }
    let blockLines: Set<number> | undefined;
    let rows: Set<number> | undefined;
    const protectedMarkdown = mapTextLines(markdown, (text, index, lines) => {
        if (!text.includes("<")) {
            return text;
        }
        blockLines ??= htmlBlockLines(lines);
        rows ??= tableLines(lines);
        // an HTML block is shown and written as it is already
        if (blockLines.has(index)) {
            return text;
        }
        const tableRow = rows.has(index);
        return outsideInlineCode(text, (part) => {
            let result = "";
            let last = 0;
            for (const {start, end} of htmlRuns(part)) {
                const run = part.slice(start, end);
                if (!needsKeeping(run, tableRow)) {
                    continue;
                }
                result += part.slice(last, start) + placeholder(sources.length);
                sources.push(run);
                last = end;
            }
            return result + part.slice(last);
        });
    });
    return {markdown: protectedMarkdown, sources};
};

const escapeAttribute = (text: string) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;");

const UNSAFE_ELEMENTS = "script, style, iframe, frame, frameset, object, embed, link, meta, base, form, noscript, template";

/** The HTML of `source` to show: without scripts, event handlers and `javascript:` URLs */
const safeDisplay = (source: string) => {
    const template = document.createElement("template");
    template.innerHTML = source;
    template.content.querySelectorAll(UNSAFE_ELEMENTS).forEach((element) => element.remove());
    template.content.querySelectorAll("*").forEach((element) => {
        for (const attribute of Array.from(element.attributes)) {
            const name = attribute.name.toLowerCase();
            if (name.startsWith("on") ||
                (/^(?:href|src|action|formaction|xlink:href)$/.test(name) && /^\s*javascript:/i.test(attribute.value))) {
                element.removeAttribute(attribute.name);
            }
        }
    });
    return template.innerHTML;
};

/** The read-only HTML node holding `source`, as Lute makes one in WYSIWYG or IR mode */
export const keptHtmlNode = (source: string, ir: boolean) => {
    // holding a block (a list...): a box around it, for the click on it and the hover outline
    const classes = (ir ? "vditor-ir__node vditor-html-inline--readonly"
        : "vditor-ir__node vditor-html-inline vditor-html-inline--readonly")
        + (BLOCK_TAG_RE.test(source) ? " vditor-html-inline--block" : "");
    // zero-width spaces around it, as Lute puts them, for the caret to stand by it
    return `​<span class="${classes}" contenteditable="false" data-type="html-inline" ${KEPT_HTML_ATTRIBUTE}="" ` +
        `data-md-source="${escapeAttribute(source)}"><span class="vditor-html-inline__display">${safeDisplay(source)}</span></span>​`;
};

/** Lute's HTML with the placeholders given back: the nodes in the text, the sources in attributes */
const restore = (html: string, sources: string[], ir: boolean) => html.replace(/(<[^>]*>)|([^<]+)/g,
    (_match, tag: string | undefined, text: string | undefined) => tag
        ? tag.replace(PLACEHOLDER_RE, (_placeholder, index: string) => escapeAttribute(sources[Number(index)] ?? ""))
        : (text as string).replace(PLACEHOLDER_RE, (_placeholder, index: string) => keptHtmlNode(sources[Number(index)] ?? "", ir)));

/** The editor's HTML with the kept nodes replaced by placeholders, and their sources */
const protectDom = (html: string) => {
    const sources: string[] = [];
    if (!html.includes(KEPT_HTML_ATTRIBUTE)) {
        return {html, sources};
    }
    const template = document.createElement("template");
    template.innerHTML = html;
    for (const node of Array.from(template.content.querySelectorAll(`[${KEPT_HTML_ATTRIBUTE}]`))) {
        node.replaceWith(placeholder(sources.length));
        sources.push(node.getAttribute("data-md-source") || "");
    }
    return {html: template.innerHTML, sources};
};

const writeSources = (markdown: string, sources: string[]) =>
    markdown.replace(PLACEHOLDER_RE, (_placeholder, index: string) => sources[Number(index)] ?? "");

/** Makes `lute` keep whole the inline HTML it would mangle (see above). */
export const keepInlineHtml = (lute: Lute) => {
    const fromMarkdown = (render: (markdown: string) => string, ir: boolean) => (markdown: string) => {
        const {markdown: text, sources} = protect(markdown);
        return sources.length ? restore(render(text), sources, ir) : render(markdown);
    };
    // a block re-read as it is typed: its kept nodes stay as they are
    const fromDom = (render: (html: string) => string, ir: boolean) => (html: string) => {
        const {html: text, sources} = protectDom(html);
        return sources.length ? restore(render(text), sources, ir) : render(html);
    };
    const toMarkdown = (render: (html: string) => string) => (html: string) => {
        const {html: text, sources} = protectDom(html);
        return sources.length ? writeSources(render(text), sources) : render(html);
    };
    lute.Md2VditorDOM = fromMarkdown(lute.Md2VditorDOM.bind(lute), false);
    lute.Md2VditorIRDOM = fromMarkdown(lute.Md2VditorIRDOM.bind(lute), true);
    lute.SpinVditorDOM = fromDom(lute.SpinVditorDOM.bind(lute), false);
    lute.SpinVditorIRDOM = fromDom(lute.SpinVditorIRDOM.bind(lute), true);
    lute.VditorDOM2Md = toMarkdown(lute.VditorDOM2Md.bind(lute));
    lute.VditorIRDOM2Md = toMarkdown(lute.VditorIRDOM2Md.bind(lute));
    return lute;
};
