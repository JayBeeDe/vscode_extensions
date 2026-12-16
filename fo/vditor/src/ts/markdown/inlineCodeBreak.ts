/**
 * Lute starts each inline code of the WYSIWYG DOM with a zero-width space, a line break
 * opportunity: a code wider than its line (a narrow table column) broke right after it, its
 * first line showing only that space in the code's padding, the rest below. The editor shows a
 * word joiner in its place, as invisible and never a break, and Lute is given its zero-width
 * space back, so the Markdown is unchanged.
 */

import {Constants} from "../constants";

/** What the editor shows in place of the zero-width space starting an inline code */
export const WORD_JOINER = "⁠";

const OPENING = '<code data-marker="`+">';
// a code holding more than that space: an empty one keeps it
const SHOWN = new RegExp(`(${OPENING})${Constants.ZWSP}(?=[^<])`, "g");
const GIVEN = new RegExp(`(${OPENING})${WORD_JOINER}`, "g");

const toEditor = (html: string) => html.includes(Constants.ZWSP) ? html.replace(SHOWN, `$1${WORD_JOINER}`) : html;
const toLute = (html: string) => html.includes(WORD_JOINER) ? html.replace(GIVEN, `$1${Constants.ZWSP}`) : html;

/** Whether `text` starts with what an inline code starts with: a zero-width space or a word joiner */
export const startsWithZwsp = (text: string) => text.startsWith(Constants.ZWSP) || text.startsWith(WORD_JOINER);

/** Makes `lute`'s WYSIWYG renderings start inline codes with a word joiner (see above). */
export const keepInlineCodeWhole = (lute: Lute) => {
    const fromMarkdown = (render: (markdown: string) => string) => (markdown: string) => toEditor(render(markdown));
    const fromDOM = (render: (html: string) => string) => (html: string) => toEditor(render(toLute(html)));
    const toMarkdown = (render: (html: string) => string) => (html: string) => render(toLute(html));
    lute.Md2VditorDOM = fromMarkdown(lute.Md2VditorDOM.bind(lute));
    lute.SpinVditorDOM = fromDOM(lute.SpinVditorDOM.bind(lute));
    lute.HTML2VditorDOM = fromDOM(lute.HTML2VditorDOM.bind(lute));
    lute.VditorDOM2Md = toMarkdown(lute.VditorDOM2Md.bind(lute));
    lute.VditorDOM2HTML = toMarkdown(lute.VditorDOM2HTML.bind(lute));
    return lute;
};
