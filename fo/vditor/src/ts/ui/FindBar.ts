import { EditorSelection, RangeSetBuilder, StateEffect, StateField } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView } from "@codemirror/view";

import { getMarkdown } from "../markdown/getMarkdown";
import { focusCodeMirror, getCodeMirrorView } from "../codeBlock/codeMirrorManager";
import { recordHistoryChange } from "../util/instantHistory";
import { fireContentInput } from "../util/saveToolbarState";
import { getNodeByPath, getNodePath } from "../util/selection";
import { isReadOnly } from "../util/readOnly";
import { closeMobileOutline, isMobileOutlineDrawerOpen } from "./mobileOutlineMenu";

const HIGHLIGHT_CLASS = "vditor-find-highlight";
const CURRENT_CLASS = "vditor-find-highlight--current";
const CSS_FIND_MATCH = "vditor-find-match";
const CSS_FIND_CURRENT = "vditor-find-current";
// inline code (`foo`) is searched like any text: only the sources searched in their CodeMirror
// view (code and math blocks) and an inline formula's hidden source are skipped
const FIND_SKIP_SELECTOR = [
    "[data-type='code-block'] pre",
    "[data-type='math-block'] pre",
    "code[data-type='math-inline']",
    ".cm-editor",
    ".vditor-cm-chrome",
    ".vditor-find-bar",
    "[hidden]",
    "[aria-hidden='true']",
    // the Markdown marks instant rendering shows around the caret (`**`, `#`, a link's URL...)
    ".vditor-ir__marker",
].join(", ");

// the text searched as one: a match never runs from one of these into the next
const FIND_BLOCK_SELECTOR = "p, li, td, th, dt, dd, h1, h2, h3, h4, h5, h6, figcaption, [data-block='0']";

const c = (name: string) => `<span class="codicon codicon-${name}" aria-hidden="true"></span>`;

type FindMatch = FindDomMatch | FindCodeMirrorMatch;

interface FindDomMatch {
    kind: "dom";
    startPath: number[];
    startOffset: number;
    endPath: number[];
    endOffset: number;
}

interface FindCodeMirrorMatch {
    kind: "cm";
    block: HTMLElement;
    view?: EditorView;
    from: number;
    to: number;
}

interface FindOptionsState {
    matchCase: boolean;
    wholeWord: boolean;
    regex: boolean;
}

interface CompiledPattern {
    global: RegExp;
    single: RegExp;
}

const cmDecorationsEffect = StateEffect.define<DecorationSet>();

const cmDecorationsField = StateField.define<DecorationSet>({
    create() {
        return Decoration.none;
    },
    update(decorations, tr) {
        decorations = decorations.map(tr.changes);
        for (const effect of tr.effects) {
            if (effect.is(cmDecorationsEffect)) {
                decorations = effect.value;
            }
        }
        return decorations;
    },
    provide: (field) => EditorView.decorations.from(field),
});

const supportsCssCustomHighlight = () => typeof CSS !== "undefined" && "highlights" in CSS;

const clampNodeOffset = (node: Node, offset: number) => {
    if (node.nodeType === 3) {
        return Math.min(Math.max(0, offset), node.textContent?.length || 0);
    }
    return Math.min(Math.max(0, offset), node.childNodes.length);
};

const ensureFindDecorationsField = (view: EditorView) => {
    if (view.state.field(cmDecorationsField, false)) {
        return;
    }
    view.dispatch({
        effects: StateEffect.appendConfig.of([cmDecorationsField]),
    });
};

/**
 * The search as the page shows it: what Markdown and HTML write around text (backticks, `**`, `~~`,
 * `==`, tags, a link's or an image's URL, a heading's `#`, a list's or a quote's mark, escapes) is
 * dropped, the text kept. A search that is nothing but such marks (`---`, `*`) is kept as typed.
 */
const searchTextOf = (query: string) => {
    let text = query
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/<\/?[a-zA-Z][^<>]*>/g, "")
        // ![alt](url) and [text](url "title"), [text][ref], [[page|label]]
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
        .replace(/\[\[([^\]|]*)\|?([^\]]*)\]\]/g, (_m, page: string, label: string) => label || page)
        .replace(/^\s*(?:#{1,6}\s+|>\s*|[-+*]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)+/, "")
        .replace(/`+/g, "")
        .replace(/(\*\*|__|~~|==)(?=\S)([\s\S]*?\S)\1/g, "$2")
        .replace(/(^|[^\w*])([*_])(?=\S)([\s\S]*?\S)\2(?![\w*])/g, "$1$3")
        .replace(/\\([\\`*_{}[\]()#+\-.!|~<>=])/g, "$1");
    if (/&(?:#\d+|#x[\da-f]+|[a-z]+);/i.test(text)) {
        const decoder = document.createElement("textarea");
        decoder.innerHTML = text;
        text = decoder.value;
    }
    return text.trim() ? text : query;
};

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildSearchSource = (query: string, options: FindOptionsState) => {
    const base = options.regex ? query : escapeRegExp(query);
    return options.wholeWord ? `\\b(?:${base})\\b` : base;
};

const buildRegexFlags = (matchCase: boolean, global: boolean) => {
    return `${global ? "g" : ""}${matchCase ? "" : "i"}`;
};

const compilePattern = (query: string, options: FindOptionsState): CompiledPattern => {
    const source = buildSearchSource(query, options);
    return {
        global: new RegExp(source, buildRegexFlags(options.matchCase, true)),
        single: new RegExp(source, buildRegexFlags(options.matchCase, false)),
    };
};

export class FindBar {
    public element: HTMLElement;
    private input: HTMLInputElement;
    private replaceInput: HTMLInputElement;
    private replaceRow: HTMLElement;
    private replaceToggleBtn: HTMLButtonElement;
    private countEl: HTMLElement;
    private matches: FindMatch[] = [];
    private currentIndex = -1;
    private vditor: IVditor;
    private options: FindOptionsState = {
        matchCase: false,
        wholeWord: false,
        regex: false,
    };
    private compiledPattern: CompiledPattern | null = null;
    private queryError: string | null = null;
    private replaceExpanded = false;
    private editorObserver: MutationObserver | null = null;
    private refreshScheduled = false;
    private focusRestoreTimer = 0;
    private activeFindField: HTMLInputElement | null = null;
    private findComposing = false;

    constructor(vditor: IVditor) {
        this.vditor = vditor;

        const i18n = window.VditorI18n;
        this.element = document.createElement("div");
        this.element.className = "vditor-find-bar";
        this.element.style.display = "none";
        this.element.innerHTML = `
            <div class="vditor-find-bar__row">
                <input
                    type="text"
                    class="vditor-find-bar__input"
                    placeholder="${i18n?.["find-placeholder"] || "Find…"}"
                />
                <span class="vditor-find-bar__count"></span>
                <button type="button" class="vditor-find-bar__option" data-option="matchCase" title="${i18n?.["find-match-case"] || "Match Case"}">Aa</button>
                <button type="button" class="vditor-find-bar__option" data-option="wholeWord" title="${i18n?.["find-whole-word"] || "Whole Word"}">W</button>
                <button type="button" class="vditor-find-bar__option" data-option="regex" title="${i18n?.["find-regex"] || "Use Regular Expression"}">.*</button>
                <button type="button" class="vditor-find-bar__option" data-action="toggle-replace" title="${i18n?.["find-toggle-replace"] || "Toggle Replace"}">R</button>
                <button type="button" class="vditor-find-bar__nav" data-dir="-1" title="${i18n?.["find-previous"] || "Previous <Shift+Enter>"}">${c("arrow-up")}</button>
                <button type="button" class="vditor-find-bar__nav" data-dir="1" title="${i18n?.["find-next"] || "Next <Enter>"}">${c("arrow-down")}</button>
            </div>
            <div class="vditor-find-bar__row vditor-find-bar__row--replace" style="display: none;">
                <input
                    type="text"
                    class="vditor-find-bar__input vditor-find-bar__input--replace"
                    placeholder="${i18n?.["replace-placeholder"] || "Replace…"}"
                />
                <button type="button" class="vditor-find-bar__action" data-action="replace">${i18n?.["find-replace"] || "Replace"}</button>
                <button type="button" class="vditor-find-bar__action" data-action="replace-all">${i18n?.["find-replace-all"] || "Replace All"}</button>
            </div>
            <button type="button" class="vditor-find-bar__close" title="${i18n?.close || "Close"}">${c("close")}</button>
        `;

        this.input = this.element.querySelector(".vditor-find-bar__input") as HTMLInputElement;
        this.replaceInput = this.element.querySelector(".vditor-find-bar__input--replace") as HTMLInputElement;
        this.replaceRow = this.element.querySelector(".vditor-find-bar__row--replace") as HTMLElement;
        this.replaceToggleBtn = this.element.querySelector("[data-action='toggle-replace']") as HTMLButtonElement;
        this.countEl = this.element.querySelector(".vditor-find-bar__count") as HTMLElement;
        // the replace on a line of its own (a narrow editor): no divider before it
        new ResizeObserver(() => {
            const wrapped = this.replaceExpanded
                && this.replaceRow.offsetTop > (this.input.parentElement as HTMLElement).offsetTop;
            this.element.classList.toggle("vditor-find-bar--wrapped", wrapped);
        }).observe(this.element);
        // a read-only page (a folder's listing) is searched, never changed: no replace
        if (isReadOnly(vditor)) {
            this.replaceToggleBtn.style.display = "none";
        }

        this.input.addEventListener("focus", () => {
            this.activeFindField = this.input;
        });
        this.replaceInput.addEventListener("focus", () => {
            this.activeFindField = this.replaceInput;
        });

        this.input.addEventListener("compositionstart", () => {
            this.findComposing = true;
        });
        this.input.addEventListener("compositionend", () => {
            this.findComposing = false;
            this.search();
        });
        this.input.addEventListener("input", (event: Event) => {
            const inputEvent = event as InputEvent;
            if (this.findComposing || inputEvent.isComposing) {
                return;
            }
            this.search();
        });

        this.input.addEventListener("keydown", (e) => {
            if (e.isComposing) {
                return;
            }
            if (e.key === "Enter") {
                e.preventDefault();
                this.navigate(e.shiftKey ? -1 : 1);
            } else if (e.key === "Escape") {
                this.hide();
            }
        });

        this.replaceInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                if (e.shiftKey) {
                    this.replaceAll();
                } else {
                    this.replaceCurrent();
                }
            } else if (e.key === "Escape") {
                this.hide();
            }
        });

        document.addEventListener("keydown", (e) => {
            if (e.key !== "Escape" || !this.isVisible()) {
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            this.hide();
        }, true);

        (this.element.querySelector("[data-dir='-1']") as HTMLElement).addEventListener("click", () => this.navigate(-1));
        (this.element.querySelector("[data-dir='1']") as HTMLElement).addEventListener("click", () => this.navigate(1));
        (this.element.querySelector(".vditor-find-bar__close") as HTMLElement).addEventListener("click", () => this.hide());
        this.replaceToggleBtn.addEventListener("click", () => this.toggleReplace());
        (this.element.querySelector("[data-action='replace']") as HTMLElement).addEventListener("click", () => this.replaceCurrent());
        (this.element.querySelector("[data-action='replace-all']") as HTMLElement).addEventListener("click", () => this.replaceAll());
        this.element.querySelectorAll<HTMLElement>("[data-option]").forEach((button) => {
            button.addEventListener("click", () => {
                const key = button.dataset.option as keyof FindOptionsState;
                this.options[key] = !this.options[key];
                button.classList.toggle("vditor-find-bar__option--active", this.options[key]);
                button.setAttribute("aria-pressed", String(this.options[key]));
                this.search();
            });
        });
    }

    private getContentEl(): HTMLElement | null {
        const mode = this.vditor.currentMode;
        if (mode === "ir") return this.vditor.element.querySelector(".vditor-ir");
        if (mode === "wysiwyg") return this.vditor.element.querySelector(".vditor-wysiwyg");
        return null;
    }

    private getScrollElement(): HTMLElement | null {
        const contentEl = this.getContentEl();
        if (!contentEl) return null;
        if (contentEl.classList.contains("vditor-reset")) {
            return contentEl;
        }
        return contentEl.querySelector(".vditor-reset") as HTMLElement | null;
    }

    private getEditorRoot(): HTMLElement | null {
        return this.getScrollElement() || this.getContentEl();
    }

    private getDomMatchRange(match: FindDomMatch): Range | null {
        const editor = this.getEditorRoot();
        if (!editor) {
            return null;
        }
        const startNode = getNodeByPath(editor, match.startPath);
        const endNode = getNodeByPath(editor, match.endPath);
        if (!startNode || !endNode) {
            return null;
        }
        try {
            const range = editor.ownerDocument.createRange();
            range.setStart(startNode, clampNodeOffset(startNode, match.startOffset));
            range.setEnd(endNode, clampNodeOffset(endNode, match.endOffset));
            return range;
        } catch {
            return null;
        }
    }

    private bindEditorRefresh() {
        this.unbindEditorRefresh();
        const editor = this.getEditorRoot();
        if (!editor) {
            return;
        }
        this.editorObserver = new MutationObserver(() => this.scheduleRefresh());
        this.editorObserver.observe(editor, {
            subtree: true,
            childList: true,
            characterData: true,
        });
    }

    private unbindEditorRefresh() {
        this.editorObserver?.disconnect();
        this.editorObserver = null;
        this.refreshScheduled = false;
    }

    private cancelRestoreFindFocus() {
        if (this.focusRestoreTimer) {
            window.clearTimeout(this.focusRestoreTimer);
            this.focusRestoreTimer = 0;
        }
    }

    /** CM lazy loading/scrolling steals focus, give it back to the find box after a delay */
    private scheduleRestoreFindFocus() {
        if (!this.isVisible()) {
            return;
        }
        this.cancelRestoreFindFocus();
        const target = this.activeFindField ?? this.input;
        const selectionStart = target.selectionStart ?? target.value.length;
        const selectionEnd = target.selectionEnd ?? selectionStart;
        this.focusRestoreTimer = window.setTimeout(() => {
            this.focusRestoreTimer = 0;
            if (!this.isVisible() || document.activeElement === target) {
                return;
            }
            target.focus({ preventScroll: true });
            target.setSelectionRange(selectionStart, selectionEnd);
        }, 0);
    }

    private scheduleRefresh() {
        if (this.refreshScheduled || !this.isVisible()) {
            return;
        }
        this.refreshScheduled = true;
        window.requestAnimationFrame(() => {
            this.refreshScheduled = false;
            if (!this.isVisible() || !this.input.value.trim()) {
                return;
            }
            const preferredIndex = this.currentIndex >= 0 ? this.currentIndex : 0;
            // the document changed (an edit, a block drawn as it scrolls into view): the matches
            // follow, the view stays where the user scrolled it
            this.search(preferredIndex, false);
        });
    }

    private getReplacementText(matchedText: string) {
        if (!this.compiledPattern) {
            return this.replaceInput.value;
        }
        return matchedText.replace(this.compiledPattern.single, this.replaceInput.value);
    }

    private buildPattern() {
        // a regular expression is taken as written; any other search, as the page shows it
        const typed = this.input.value.trim();
        const query = typed && !this.options.regex ? searchTextOf(typed).trim() : typed;
        if (!query) {
            this.compiledPattern = null;
            this.queryError = null;
            return null;
        }

        try {
            this.compiledPattern = compilePattern(query, this.options);
            this.queryError = null;
            return this.compiledPattern;
        } catch {
            this.compiledPattern = null;
            this.queryError = window.VditorI18n?.["find-invalid-regex"] || "Invalid regular expression";
            return null;
        }
    }

    private scrollDomMatchIntoView(match: FindDomMatch) {
        const range = this.getDomMatchRange(match);
        if (!range) {
            return;
        }
        const scrollEl = this.getScrollElement();
        const markRect = range.getBoundingClientRect();
        if (!scrollEl || (markRect.width === 0 && markRect.height === 0)) {
            range.startContainer.parentElement?.scrollIntoView({ block: "nearest", inline: "nearest" });
            return;
        }
        const scrollRect = scrollEl.getBoundingClientRect();
        const padding = 40;
        if (markRect.top < scrollRect.top + padding) {
            scrollEl.scrollTop += markRect.top - scrollRect.top - padding;
        } else if (markRect.bottom > scrollRect.bottom - padding) {
            scrollEl.scrollTop += markRect.bottom - scrollRect.bottom + padding;
        }
    }

    private scrollCodeMirrorMatchIntoView(match: FindCodeMirrorMatch) {
        const view = this.ensureCodeMirrorMatchView(match);
        if (!view) {
            match.block.scrollIntoView({ block: "nearest", inline: "nearest" });
            return;
        }
        view.dispatch({
            effects: EditorView.scrollIntoView(match.from, { y: "center" }),
            selection: EditorSelection.cursor(match.from),
        });
    }

    private ensureCodeMirrorMatchView(match: FindCodeMirrorMatch) {
        const currentView = getCodeMirrorView(match.block);
        if (currentView) {
            match.view = currentView;
            return currentView;
        }
        focusCodeMirror(match.block, true, this.vditor);
        const mountedView = getCodeMirrorView(match.block);
        if (mountedView) {
            match.view = mountedView;
        }
        return mountedView;
    }

    private setReplaceExpanded(expanded: boolean) {
        expanded = expanded && !isReadOnly(this.vditor);
        this.replaceExpanded = expanded;
        this.replaceRow.style.display = expanded ? "flex" : "none";
        this.replaceToggleBtn.classList.toggle("vditor-find-bar__option--active", expanded);
        this.replaceToggleBtn.setAttribute("aria-pressed", String(expanded));
    }

    private toggleReplace() {
        this.setReplaceExpanded(!this.replaceExpanded);
        if (this.replaceExpanded) {
            this.replaceInput.focus();
            this.replaceInput.select();
        } else {
            this.focusInput();
        }
    }

    /** Finds the matches anew; `reveal` scrolls the current one into view */
    private search(preferredIndex = 0, reveal = true) {
        this.clearHighlights();
        const compiled = this.buildPattern();
        if (!compiled) {
            this.updateCount();
            return;
        }

        const contentEl = this.getContentEl();
        if (!contentEl) return;

        this.collectDomMatches(contentEl, compiled);
        this.applyCodeMirrorHighlights(contentEl, compiled);
        this.sortMatchesInDocumentOrder();
        this.currentIndex = this.matches.length > 0
            ? Math.min(Math.max(preferredIndex, 0), this.matches.length - 1)
            : -1;
        this.updateCurrent(reveal);
        this.updateCount();
    }

    private collectDomMatches(root: HTMLElement, compiled: CompiledPattern) {
        const editorRoot = this.getEditorRoot();
        if (!editorRoot) {
            return;
        }

        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                const parent = node.parentElement;
                if (!parent) return NodeFilter.FILTER_REJECT;
                if (parent.closest(FIND_SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT;
                return NodeFilter.FILTER_ACCEPT;
            },
        });

        // the text of each block searched as one, across its formatting (`foo **bar**` is found
        // as "foo bar") and without the zero-width spaces the editor puts around inline code: each
        // character remembers its text node and offset, a match running from one node to another
        const blocks: { text: string; at: { node: Text; offset: number }[] }[] = [];
        let lastBlock: Element | null | undefined;
        let node: Node | null;
        while ((node = walker.nextNode())) {
            const textNode = node as Text;
            const block = textNode.parentElement?.closest(FIND_BLOCK_SELECTOR) ?? null;
            if (block !== lastBlock || blocks.length === 0) {
                blocks.push({ text: "", at: [] });
                lastBlock = block;
            }
            const current = blocks[blocks.length - 1];
            const data = textNode.data;
            for (let offset = 0; offset < data.length; offset++) {
                if (data[offset] !== "\u200b") {
                    current.text += data[offset];
                    current.at.push({ node: textNode, offset });
                }
            }
        }

        for (const block of blocks) {
            const regex = new RegExp(compiled.global.source, compiled.global.flags);
            let match: RegExpExecArray | null;
            while ((match = regex.exec(block.text)) !== null) {
                const matchedText = match[0];
                if (!matchedText) {
                    regex.lastIndex += 1;
                    continue;
                }
                const start = block.at[match.index];
                const last = block.at[match.index + matchedText.length - 1];
                const startPath = getNodePath(editorRoot, start.node);
                const endPath = getNodePath(editorRoot, last.node);
                if (!startPath || !endPath) {
                    continue;
                }
                this.matches.push({
                    kind: "dom",
                    startPath,
                    startOffset: start.offset,
                    endPath,
                    endOffset: last.offset + 1,
                });
            }
        }
    }

    private renderDomHighlights() {
        if (!supportsCssCustomHighlight()) {
            return;
        }
        const matchRanges: Range[] = [];
        const currentRanges: Range[] = [];
        for (let i = 0; i < this.matches.length; i++) {
            const match = this.matches[i];
            if (match.kind !== "dom") {
                continue;
            }
            const range = this.getDomMatchRange(match);
            if (!range) {
                continue;
            }
            if (i === this.currentIndex) {
                currentRanges.push(range);
            } else {
                matchRanges.push(range);
            }
        }
        CSS.highlights.set(CSS_FIND_MATCH, new Highlight(...matchRanges));
        CSS.highlights.set(CSS_FIND_CURRENT, new Highlight(...currentRanges));
    }

    private clearDomHighlights() {
        if (!supportsCssCustomHighlight()) {
            return;
        }
        CSS.highlights.delete(CSS_FIND_MATCH);
        CSS.highlights.delete(CSS_FIND_CURRENT);
    }

    private applyCodeMirrorHighlights(root: HTMLElement, compiled: CompiledPattern) {
        const blockElements = root.querySelectorAll<HTMLElement>("[data-type='code-block'], [data-type='math-block']");
        for (const blockElement of blockElements) {
            const view = getCodeMirrorView(blockElement);
            if (view) {
                ensureFindDecorationsField(view);
            }
            const text = view?.state.doc.toString()
                ?? blockElement.querySelector("pre code, code")?.textContent
                ?? "";
            const regex = new RegExp(compiled.global.source, compiled.global.flags);
            let match: RegExpExecArray | null;
            while ((match = regex.exec(text)) !== null) {
                const matchedText = match[0];
                if (!matchedText) {
                    regex.lastIndex += 1;
                    continue;
                }
                this.matches.push({
                    kind: "cm",
                    block: blockElement,
                    view,
                    from: match.index,
                    to: match.index + matchedText.length,
                });
            }
        }
        this.updateCodeMirrorDecorations();
    }

    private sortMatchesInDocumentOrder() {
        this.matches.sort((a, b) => {
            if (a.kind === "cm" && b.kind === "cm" && a.block === b.block) {
                return a.from - b.from;
            }
            const editor = this.getEditorRoot();
            const aNode = a.kind === "dom"
                ? (editor ? getNodeByPath(editor, a.startPath) : null)
                : a.block;
            const bNode = b.kind === "dom"
                ? (editor ? getNodeByPath(editor, b.startPath) : null)
                : b.block;
            if (!aNode || !bNode) {
                return 0;
            }
            if (aNode === bNode) {
                if (a.kind === "cm" && b.kind === "cm") {
                    return a.from - b.from;
                }
                return 0;
            }
            const position = aNode.compareDocumentPosition(bNode);
            if (position & Node.DOCUMENT_POSITION_FOLLOWING) {
                return -1;
            }
            if (position & Node.DOCUMENT_POSITION_PRECEDING) {
                return 1;
            }
            return 0;
        });
    }

    private updateCodeMirrorDecorations() {
        const cmMatchesByView = new Map<EditorView, Array<{ match: FindCodeMirrorMatch; index: number }>>();
        this.matches.forEach((match, index) => {
            if (match.kind !== "cm") {
                return;
            }
            if (!match.view) {
                return;
            }
            const matches = cmMatchesByView.get(match.view) || [];
            matches.push({ match, index });
            cmMatchesByView.set(match.view, matches);
        });

        const views = new Set<EditorView>();
        this.getContentEl()?.querySelectorAll<HTMLElement>("[data-type='code-block'], [data-type='math-block']").forEach((blockElement) => {
            const view = getCodeMirrorView(blockElement);
            if (view) {
                views.add(view);
            }
        });

        views.forEach((view) => {
            ensureFindDecorationsField(view);
            const builder = new RangeSetBuilder<Decoration>();
            const matches = cmMatchesByView.get(view) || [];
            for (const { match, index } of matches) {
                const className = index === this.currentIndex
                    ? `${HIGHLIGHT_CLASS} ${CURRENT_CLASS}`
                    : HIGHLIGHT_CLASS;
                builder.add(match.from, match.to, Decoration.mark({ class: className }));
            }
            view.dispatch({
                effects: cmDecorationsEffect.of(builder.finish()),
            });
        });
    }

    private clearHighlights() {
        this.clearDomHighlights();
        const contentEl = this.getContentEl();
        contentEl?.querySelectorAll<HTMLElement>("[data-type='code-block'], [data-type='math-block']").forEach((blockElement) => {
            const view = getCodeMirrorView(blockElement);
            if (!view) {
                return;
            }
            ensureFindDecorationsField(view);
            view.dispatch({
                effects: cmDecorationsEffect.of(Decoration.none),
            });
        });
        this.matches = [];
        this.currentIndex = -1;
    }

    private navigate(dir: 1 | -1) {
        if (this.matches.length === 0) return;
        this.currentIndex = (this.currentIndex + dir + this.matches.length) % this.matches.length;
        this.updateCurrent();
        this.updateCount();
    }

    private updateCurrent(reveal = true) {
        const currentMatch = this.currentIndex >= 0 ? this.matches[this.currentIndex] : undefined;
        // mounting a code block's editor focuses it: only to show its match
        if (currentMatch?.kind === "cm" && reveal) {
            this.ensureCodeMirrorMatchView(currentMatch);
        }
        this.renderDomHighlights();
        this.updateCodeMirrorDecorations();
        if (currentMatch && reveal) {
            if (currentMatch.kind === "dom") {
                this.scrollDomMatchIntoView(currentMatch);
            } else {
                this.scrollCodeMirrorMatchIntoView(currentMatch);
                this.scheduleRestoreFindFocus();
            }
        }
    }

    private updateCount() {
        if (this.queryError) {
            this.countEl.textContent = this.queryError;
            this.countEl.classList.add("vditor-find-bar__count--none");
            return;
        }
        if (this.matches.length > 0) {
            this.countEl.textContent = `${this.currentIndex + 1} / ${this.matches.length}`;
            this.countEl.classList.remove("vditor-find-bar__count--none");
        } else {
            this.countEl.textContent = window.VditorI18n?.["find-no-result"] || "No results";
            this.countEl.classList.toggle("vditor-find-bar__count--none", !!this.input.value.trim());
        }
    }

    /** An element's text as the page shows it: without the Markdown marks and what is not searched */
    private visibleText(element: Element) {
        let text = "";
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
            if (!node.parentElement?.closest(FIND_SKIP_SELECTOR)) {
                text += node.textContent || "";
            }
        }
        return text.replace(/\u200b/g, "");
    }

    private replaceDomMatch(match: FindDomMatch) {
        const range = this.getDomMatchRange(match);
        if (!range) {
            return false;
        }
        if (range.startContainer === range.endContainer) {
            const replacement = this.getReplacementText(range.toString());
            range.deleteContents();
            range.insertNode(document.createTextNode(replacement));
            range.startContainer.parentNode?.normalize();
            return true;
        }
        // a match across formatting (`keeps **HTML**`): only its text changes, the replacement where
        // it starts, the elements and the Markdown marks between kept (instant rendering drops an
        // edit that removes them)
        const texts: Text[] = [];
        const walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
            if (range.intersectsNode(node) && !node.parentElement?.closest(FIND_SKIP_SELECTOR)) {
                texts.push(node as Text);
            }
        }
        const parts = texts.map((text) => ({
            text,
            from: text === range.startContainer ? range.startOffset : 0,
            to: text === range.endContainer ? range.endOffset : text.length,
        }));
        // the text matched, as the page shows it (without the marks and the zero-width spaces)
        const replacement = this.getReplacementText(parts.map(({ text, from, to }) => text.data.slice(from, to))
            .join("").replace(/\u200b/g, ""));
        parts.forEach(({ text, from, to }, index) => {
            text.replaceData(from, to - from, index === 0 ? replacement : "");
        });
        // what is left of a formatting the match ended in (`** blocks**`) starts with no space: it
        // goes before the formatting, where Markdown still reads it as bold or italic
        const first = parts[0].text;
        for (const { text } of parts.slice(1)) {
            const space = /^\s+/.exec(text.data)?.[0];
            let outer: Node = text;
            while (outer.parentNode && !outer.parentNode.contains(first)
                && !(outer.parentNode as Element).matches?.(FIND_BLOCK_SELECTOR)) {
                outer = outer.parentNode;
            }
            if (space && outer !== text && text.data.length > space.length) {
                text.deleteData(0, space.length);
                outer.parentNode?.insertBefore(document.createTextNode(space), outer);
            }
            // a formatting the match took whole goes, with its marks (`****`)
            if (outer !== text && outer.isConnected && this.visibleText(outer as Element) === "") {
                outer.parentNode?.removeChild(outer);
            }
        }
        return true;
    }

    private replaceCodeMirrorMatch(match: FindCodeMirrorMatch) {
        const view = this.ensureCodeMirrorMatchView(match);
        if (!view) {
            return false;
        }
        const matchedText = view.state.sliceDoc(match.from, match.to);
        const replacement = this.getReplacementText(matchedText);
        view.dispatch({
            changes: { from: match.from, to: match.to, insert: replacement },
            selection: EditorSelection.cursor(match.from + replacement.length),
            effects: EditorView.scrollIntoView(match.from + replacement.length, { y: "center" }),
        });
        return true;
    }

    private onReplaceApplied(touchedDom: boolean) {
        if (touchedDom) {
            recordHistoryChange(this.vditor);
            return;
        }
        fireContentInput(this.vditor, getMarkdown(this.vditor));
        this.vditor.undo.resetIcon(this.vditor);
    }

    private replaceCurrent() {
        if (this.matches.length === 0 || !this.compiledPattern) {
            return;
        }
        const index = this.currentIndex >= 0 ? this.currentIndex : 0;
        const match = this.matches[index];
        const replaced = match.kind === "dom"
            ? this.replaceDomMatch(match)
            : this.replaceCodeMirrorMatch(match);
        if (!replaced) {
            return;
        }
        this.onReplaceApplied(match.kind === "dom");
        this.search(index);
    }

    private replaceAll() {
        if (this.matches.length === 0 || !this.compiledPattern) {
            return;
        }

        let touchedDom = false;
        const domMatches = this.matches.filter((match): match is FindDomMatch => match.kind === "dom");
        for (let i = domMatches.length - 1; i >= 0; i--) {
            touchedDom = this.replaceDomMatch(domMatches[i]) || touchedDom;
        }

        const cmChangesByView = new Map<EditorView, Array<{ from: number; to: number; insert: string }>>();
        this.matches.forEach((match) => {
            if (match.kind !== "cm") {
                return;
            }
            const view = this.ensureCodeMirrorMatchView(match);
            if (!view) {
                return;
            }
            const matchedText = view.state.sliceDoc(match.from, match.to);
            const changes = cmChangesByView.get(view) || [];
            changes.push({
                from: match.from,
                to: match.to,
                insert: this.getReplacementText(matchedText),
            });
            cmChangesByView.set(view, changes);
        });

        cmChangesByView.forEach((changes, view) => {
            if (changes.length === 0) {
                return;
            }
            changes.sort((a, b) => a.from - b.from);
            view.dispatch({ changes });
        });

        this.onReplaceApplied(touchedDom);
        this.search();
    }

    public focusInput() {
        this.activeFindField = this.input;
        this.input.focus();
        this.input.select();
    }

    /**
     * The text selected in the editor, to search for: in the page, or in a code editor (a code
     * block, the source mode), whose own selection is read. Only a selection on one line, as VS Code.
     */
    private getSelectedText(): string {
        const selection = window.getSelection();
        let node: Node | null = selection && selection.rangeCount > 0 && !selection.isCollapsed
            ? selection.anchorNode
            : null;
        if (!node && document.activeElement?.closest(".cm-editor")) {
            node = document.activeElement;
        }
        const element = node instanceof Element ? node : node?.parentElement;
        if (!element || !this.vditor.element.contains(element) || this.element.contains(element)
            || this.vditor.toolbar.element.contains(element)) {
            return "";
        }
        let text = "";
        const cmEditor = element.closest<HTMLElement>(".cm-editor");
        if (cmEditor) {
            const view = EditorView.findFromDOM(cmEditor);
            const main = view?.state.selection.main;
            text = view && main && !main.empty ? view.state.sliceDoc(main.from, main.to) : "";
        } else if (selection) {
            text = selection.toString();
        }
        return text.trim() && !/[\r\n]/.test(text) ? text : "";
    }

    /** Ctrl+F, Ctrl+H or the search button: the selected text, if any, becomes the search */
    public seedFromSelection() {
        const text = this.getSelectedText();
        if (!text || text === this.input.value) {
            return;
        }
        this.input.value = text;
        if (this.isVisible()) {
            this.search();
        }
    }

    /** Whether the replace row is open */
    public isReplaceExpanded() {
        return this.replaceExpanded;
    }

    /** Ctrl+F on the open bar: back to the search alone, its replace row folded */
    public focusFindOnly() {
        this.setReplaceExpanded(false);
        this.focusInput();
    }

    public focusReplaceInput() {
        this.activeFindField = this.replaceInput;
        this.setReplaceExpanded(true);
        this.replaceInput.focus();
        this.replaceInput.select();
    }

    /** The toolbar's search button shows whether the bar is open */
    private setButtonActive(active: boolean) {
        const button = this.vditor.toolbar.elements.find?.firstElementChild;
        button?.classList.toggle("vditor-menu--current", active);
        button?.setAttribute("aria-pressed", String(active));
    }

    /** Opening the bar: the narrow editor's outline drawer, over the page like a menu, closes */
    private open() {
        if (isMobileOutlineDrawerOpen(this.vditor)) {
            closeMobileOutline(this.vditor);
        }
        this.element.style.display = "flex";
        this.setButtonActive(true);
    }

    public show(shouldFocusInput = false) {
        this.open();
        this.setReplaceExpanded(false);
        this.activeFindField = this.input;
        this.bindEditorRefresh();
        if (this.input.value.trim()) {
            this.search();
        } else {
            this.updateCount();
        }
        if (shouldFocusInput) {
            this.focusInput();
        }
    }

    public showReplace() {
        this.open();
        this.bindEditorRefresh();
        if (this.input.value.trim()) {
            this.search();
        } else {
            this.updateCount();
        }
        this.setReplaceExpanded(true);
        this.focusInput();
    }

    public hide() {
        this.element.style.display = "none";
        this.setButtonActive(false);
        this.setReplaceExpanded(false);
        this.findComposing = false;
        this.cancelRestoreFindFocus();
        this.unbindEditorRefresh();
        this.clearHighlights();
    }

    public toggle(shouldFocusInput = false) {
        if (this.isVisible()) {
            this.hide();
        } else {
            this.show(shouldFocusInput);
        }
    }

    public isVisible() {
        return this.element.style.display === "flex";
    }

    /**
     * Shows the find bar searching `text` literally (no case, word or regex option), on its match
     * number `index` (0-based): a search result opened from VS Code. The editor keeps the focus.
     */
    public revealMatch(text: string, index: number) {
        this.options = { matchCase: false, wholeWord: false, regex: false };
        this.element.querySelectorAll<HTMLElement>("[data-option]").forEach((button) => {
            button.classList.remove("vditor-find-bar__option--active");
            button.setAttribute("aria-pressed", "false");
        });
        this.input.value = text;
        this.show(false);
        this.search(index);
    }
}
