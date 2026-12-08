import { keepBlockIdInCopy } from "../markdown/luteRoundTrip";
import {isReadOnly} from "../util/readOnly";
import { Constants } from "../constants";
import { hidePanel } from "../toolbar/setToolbar";
import { isCtrl, isFirefox, isMacPlatform } from "../util/compatibility";
import {
    bindImageLoadingState,
    blurEvent,
    copyEvent, cutEvent,
    dropEvent,
    focusEvent,
    hotkeyEvent,
    selectEvent,
    wheelZoomFontSizeEvent,
} from "../util/editorCommonEvent";
import { isHeadingMD, isHrMD, paste, splitHeadingOnNewline } from "../util/fixBrowserBehavior";
import { insertPastedCode } from "../util/processCode";
import {
    hasClosestBlock, hasClosestByAttribute,
    hasClosestByClassName, hasClosestByMatchTag,
} from "../util/hasClosest";
import { hasClosestByHeadings } from "../util/hasClosestByHeadings";
import { isDeleteInput } from "../util/instantHistory";
import { flushBufferedHistory, trackHistoryInputFromEvent } from "../util/historyInputBuffer";
import { canUsePlainTextFastPath } from "../util/plainTextFastPath";
import {
    preventImpreciseLineStartClick,
    getCursorPosition,
    getEditorRange,
    getSelectPosition,
    setRangeByWbr,
    setSelectionFocus,
} from "../util/selection";
import { clickToc, scheduleRenderToc } from "../util/toc";
import { scheduleHighlightToolbar } from "../util/highlightToolbar";
import { afterRenderEvent } from "./afterRenderEvent";
import {
    focusLinkPopoverHrefEnd,
    genAPopover,
    genImagePopover,
    genLinkRefPopover,
    getPopoverSourceElement,
    highlightToolbarWYSIWYG,
    isElementVisibleInEditorViewport,
    repositionEditPopover,
} from "./highlightToolbarWYSIWYG";
import { getRenderElementNextNode, modifyPre } from "./inlineTag";
import { input } from "./input";
import {
    focusCodeBlock, isCmCodeBlock, isInsideCodeBlockChrome, isInsideCodeMirror,
    getCodeMirrorSelectionTextForCopy,
    isSpecialBlock,
    isSpecialPreviewBlock,
    sanitizeCodeBlocksInCopyFragment,
    setupLazyCodeMirrorObserver,
} from "../codeBlock/codeMirrorManager";
import { focusWysiwygCodeBlock, showCode } from "./showCode";
import { getMarkdown } from "../markdown/getMarkdown";
import { fireContentInput } from "../util/saveToolbarState";
import { linkClickEvent } from "../util/linkClick";
import { EDITOR_TOOLTIP_ATTRIBUTE, linkHoverTooltipEvent } from "../util/linkHoverTooltip";
import { initTableHandle } from "./tableHandle";
import { expandMarkerWithMathSync } from "../ir/expandMarkerSync";
import { handleHtmlEditorClick, isHtmlContentClick } from "../htmlInline/htmlInlineEditor";
import { handleFrontMatterEditorClick } from "../codeBlock/frontMatterEditor";

class WYSIWYG {
    public range: Range;
    public element: HTMLPreElement;
    public popover: HTMLDivElement;
    public afterRenderTimeoutId: number;
    public afterRenderLastAt = 0;
    public hlToolbarTimeoutId: number;
    public preventInput: boolean;
    public composingLock = false;
    private scrollListener: () => void;
    private impreciseLineClickHandled = false;

    constructor(vditor: IVditor) {
        const divElement = document.createElement("div");
        divElement.className = "vditor-wysiwyg";

        divElement.innerHTML = `<pre class="vditor-reset" placeholder="${vditor.options.placeholder}"
 contenteditable="true" spellcheck="false"></pre>
<div class="vditor-panel vditor-panel--none"></div>`;

        this.element = divElement.firstElementChild as HTMLPreElement;
        this.popover = divElement.lastElementChild as HTMLDivElement;

        this.bindEvent(vditor);

        initTableHandle(vditor, divElement, this.element);

        linkClickEvent(vditor, divElement);
        linkHoverTooltipEvent(vditor, this.element);
        focusEvent(vditor, this.element);
        blurEvent(vditor, this.element);
        hotkeyEvent(vditor, this.element);
        wheelZoomFontSizeEvent(vditor, this.element);
        selectEvent(vditor, this.element);
        dropEvent(vditor, this.element);
        copyEvent(vditor, this.element, this.copy);
        cutEvent(vditor, this.element, this.copy);
        bindImageLoadingState(this.element);
        setupLazyCodeMirrorObserver(vditor);
    }

    public unbindListener() {
        window.removeEventListener("scroll", this.scrollListener);
    }

    private isAbsoluteEditPopover() {
        return this.popover.classList.contains("vditor-panel--link")
            || this.popover.classList.contains("vditor-panel--link-ref")
            || this.popover.classList.contains("vditor-panel--image")
            || this.popover.classList.contains("vditor-panel--html-inline");
    }

    private copy(event: ClipboardEvent, vditor: IVditor) {
        const cmSelectionText = getCodeMirrorSelectionTextForCopy(vditor);

        if (isInsideCodeMirror(event.target)) {
            if (!event.defaultPrevented && cmSelectionText) {
                event.preventDefault();
                event.stopPropagation();
                event.clipboardData.setData("text/plain", cmSelectionText);
                event.clipboardData.setData("text/html", "");
            }
            return;
        }

        const range = getSelection().getRangeAt(0);
        if (range.toString() === "") {
            if (cmSelectionText) {
                event.preventDefault();
                event.stopPropagation();
                event.clipboardData.setData("text/plain", cmSelectionText);
                event.clipboardData.setData("text/html", "");
            }
            return;
        }
        event.stopPropagation();
        event.preventDefault();

        const codeElement = hasClosestByMatchTag(range.startContainer, "CODE");
        const codeEndElement = hasClosestByMatchTag(range.endContainer, "CODE");
        if (codeElement && codeEndElement && codeEndElement.isSameNode(codeElement)) {
            if (codeElement.parentElement.tagName === "PRE") {
                event.clipboardData.setData("text/plain", range.toString());
                event.clipboardData.setData("text/html", buildCopiedCodeHTML(codeElement, range.toString(), true));
                return;
            }

            event.clipboardData.setData("text/plain", range.toString());
            event.clipboardData.setData("text/html", buildCopiedCodeHTML(codeElement, range.toString(), false));
            return;
        }

        const rangeElement = (range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE ?
            range.commonAncestorContainer as HTMLElement :
            range.commonAncestorContainer.parentElement) as HTMLElement | null;
        if (rangeElement && rangeElement.children.length === 1 && rangeElement.firstElementChild?.tagName === "CODE") {
            const onlyCodeChild = rangeElement.firstElementChild as HTMLElement;
            event.clipboardData.setData("text/plain", range.toString());
            event.clipboardData.setData("text/html", buildCopiedCodeHTML(onlyCodeChild, range.toString(),
                rangeElement.tagName === "PRE"));
            return;
        }

        const aElement = hasClosestByMatchTag(range.startContainer, "A");
        const aEndElement = hasClosestByMatchTag(range.endContainer, "A");
        if (aElement && aEndElement && aEndElement.isSameNode(aElement)) {
            let aTitle = aElement.getAttribute("title") || "";
            if (aTitle) {
                aTitle = ` "${aTitle}"`;
            }
            event.clipboardData.setData("text/plain",
                `[${range.toString()}](${aElement.getAttribute("href")}${aTitle})`);
            event.clipboardData.setData("text/html", "");
            return;
        }

        const tempElement = document.createElement("div");
        tempElement.appendChild(range.cloneContents());
        sanitizeCodeBlocksInCopyFragment(tempElement, vditor.wysiwyg.element, range);
        keepBlockIdInCopy(tempElement, range);

        event.clipboardData.setData("text/plain", vditor.lute.VditorDOM2Md(tempElement.innerHTML).trim());
        event.clipboardData.setData("text/html", "");
    }

    private bindEvent(vditor: IVditor) {
        this.unbindListener();
        window.addEventListener("scroll", this.scrollListener = () => {
            hidePanel(vditor, ["hint"]);
            if (this.popover.style.display !== "block") {
                return;
            }
            if (this.isAbsoluteEditPopover()) {
                const sourceElement = getPopoverSourceElement(vditor);
                if (sourceElement && !isElementVisibleInEditorViewport(this.element, sourceElement)) {
                    hidePanel(vditor, ["popover"]);
                    return;
                }
                if (sourceElement) {
                    repositionEditPopover(vditor, sourceElement);
                }
                return;
            }
            const top = parseInt(this.popover.getAttribute("data-top"), 10);
            if (vditor.options.height !== "auto") {
                if (vditor.options.toolbarConfig.pin && vditor.toolbar.element.getBoundingClientRect().top === 0) {
                    this.popover.style.top = Math.max(window.scrollY - vditor.element.offsetTop - 8,
                        Math.min(top - vditor.wysiwyg.element.scrollTop, this.element.clientHeight - 21)) + "px";
                }
                return;
            } else if (!vditor.options.toolbarConfig.pin) {
                return;
            }
            this.popover.style.top = Math.max(top, (window.scrollY - vditor.element.offsetTop - 8)) + "px";
        });

        this.element.addEventListener("scroll", () => {
            hidePanel(vditor, ["hint"]);
            if (this.popover.style.display !== "block") {
                return;
            }
            if (this.isAbsoluteEditPopover()) {
                const sourceElement = getPopoverSourceElement(vditor);
                if (sourceElement && !isElementVisibleInEditorViewport(this.element, sourceElement)) {
                    hidePanel(vditor, ["popover"]);
                    return;
                }
                if (sourceElement) {
                    repositionEditPopover(vditor, sourceElement);
                }
                return;
            }
            const top = parseInt(this.popover.getAttribute("data-top"), 10) - vditor.wysiwyg.element.scrollTop;
            let max = -8;
            if (vditor.options.toolbarConfig.pin && vditor.toolbar.element.getBoundingClientRect().top === 0) {
                max = window.scrollY - vditor.element.offsetTop + max;
            }
            this.popover.style.top = Math.max(max, Math.min(top, this.element.clientHeight - 21)) + "px";
        });

        this.element.addEventListener("paste", (event: ClipboardEvent & { target: HTMLElement }) => {
            paste(vditor, event, {
                pasteCode: (code: string) => {
                    insertPastedCode(vditor, code);
                },
            });
        });

        // CJK input handling
        this.element.addEventListener("compositionstart", () => {
            this.composingLock = true;
        });

        this.element.addEventListener("compositionend", (event: InputEvent) => {
            if (isInsideCodeMirror(event.target) || isInsideCodeBlockChrome(event.target)) {
                return;
            }
            const headingElement = hasClosestByHeadings(getSelection().getRangeAt(0).startContainer);
            if (headingElement && headingElement.textContent === "") {
                // Delete empty heading https://github.com/Vanessa219/vditor/issues/150
                scheduleRenderToc(vditor);
                return;
            }
            if (!isFirefox()) {
                input(vditor, getSelection().getRangeAt(0).cloneRange(), event);
            }
            this.composingLock = false;
        });

        this.element.addEventListener("input", (event: InputEvent) => {
            if (isInsideCodeMirror(event.target) || isInsideCodeBlockChrome(event.target)) {
                return;
            }
            if (event.inputType === "deleteByDrag" || event.inputType === "insertFromDrop") {
                // https://github.com/Vanessa219/vditor/issues/801 editor content drag-and-drop issue
                return;
            }
            const recordInstantDelete = isDeleteInput(event);
            if (recordInstantDelete) {
                trackHistoryInputFromEvent(vditor, event);
            }
            if (this.preventInput) {
                this.preventInput = false;
                afterRenderEvent(vditor);
                return;
            }
            if (this.composingLock || event.data === "‘" || event.data === "“" || event.data === "《") {
                afterRenderEvent(vditor);
                return;
            }
            const range = getSelection().getRangeAt(0);
            let blockElement = hasClosestBlock(range.startContainer);
            if (!blockElement) {
                // Not wrapped in a block element
                modifyPre(vditor, range);
                blockElement = hasClosestBlock(range.startContainer);
            }
            if (!blockElement) {
                return;
            }

            let shouldFlushHistory = false;
            if (!recordInstantDelete) {
                shouldFlushHistory = trackHistoryInputFromEvent(vditor, event);
            }

            // Handle leading and trailing spaces
            const startOffset = getSelectPosition(blockElement, vditor.wysiwyg.element, range).start;

            // Spaces can be typed at the start
            let startSpace = true;
            for (let i = startOffset - 1; i > blockElement.textContent.substr(0, startOffset).lastIndexOf("\n"); i--) {
                if (blockElement.textContent.charAt(i) !== " " &&
                    // Deleting before multiple tabs must not create a code block https://github.com/Vanessa219/vditor/issues/162 1
                    blockElement.textContent.charAt(i) !== "\t") {
                    startSpace = false;
                    break;
                }
            }
            if (startOffset === 0) {
                startSpace = false;
            }

            // Spaces can be typed at the end
            let endSpace = true;
            for (let i = startOffset - 1; i < blockElement.textContent.length; i++) {
                if (blockElement.textContent.charAt(i) !== " " && blockElement.textContent.charAt(i) !== "\n") {
                    endSpace = false;
                    break;
                }
            }

            const headingElement = hasClosestByHeadings(getSelection().getRangeAt(0).startContainer);
            if (headingElement && headingElement.textContent === "") {
                // Delete empty heading https://github.com/Vanessa219/vditor/issues/150
                scheduleRenderToc(vditor);
                headingElement.remove();
            } else if (headingElement && splitHeadingOnNewline(vditor, headingElement)) {
                scheduleRenderToc(vditor);
            }

            if ((startSpace && blockElement.getAttribute("data-type") !== "code-block")
                || endSpace || isHeadingMD(blockElement.innerHTML) ||
                (isHrMD(blockElement.innerHTML) && blockElement.previousElementSibling)) {
                fireContentInput(vditor, getMarkdown(vditor));
                if (shouldFlushHistory) {
                    flushBufferedHistory(vditor);
                } else {
                    afterRenderEvent(vditor);
                }
                return;
            }

            if (canUsePlainTextFastPath(vditor, event)) {
                if (shouldFlushHistory) {
                    flushBufferedHistory(vditor);
                } else {
                    afterRenderEvent(vditor);
                }
                return;
            }

            input(vditor, range, event);
            if (shouldFlushHistory) {
                flushBufferedHistory(vditor);
            }
        });

        // rendered HTML and the front matter's panel are read-only here: their tooltip says so, and
        // how to edit them
        this.element.addEventListener("mouseover", (event: MouseEvent & { target: HTMLElement }) => {
            // a read-only page (a folder's listing) says so everywhere, but where something has a
            // tooltip of its own (a link, a titled image…): a tooltip the browser never shows, the
            // nearest one showing in the editor's tooltip box (util/linkHoverTooltip.ts)
            if (isReadOnly(vditor)) {
                this.element.setAttribute(EDITOR_TOOLTIP_ATTRIBUTE, window.VditorI18n.readOnlyPage);
                return;
            }
            // in the editor's tooltip box only: a title would be shown by the browser in its own
            // style, in place of the tooltip of what the HTML holds (an image's), taken off on hover
            const html = event.target.closest?.(
                "[data-type='html-block'][contenteditable='false'], [data-type='html-inline'][contenteditable='false']");
            const key = isMacPlatform() ? "⌥" : "Alt";
            if (html && !html.hasAttribute(EDITOR_TOOLTIP_ATTRIBUTE)) {
                html.setAttribute(EDITOR_TOOLTIP_ATTRIBUTE, window.VditorI18n.htmlReadOnly.replace("{key}", key));
            }
            const panel = event.target.closest?.("[data-type='yaml-front-matter'] .vditor-properties");
            if (panel && !panel.hasAttribute(EDITOR_TOOLTIP_ATTRIBUTE)) {
                panel.setAttribute(EDITOR_TOOLTIP_ATTRIBUTE, window.VditorI18n.frontMatterReadOnly.replace("{key}", key));
            }
        });

        this.element.addEventListener("mousedown", (event: MouseEvent & { target: HTMLElement }) => {
            if (isInsideCodeMirror(event.target) || isInsideCodeBlockChrome(event.target)) {
                return;
            }
            this.impreciseLineClickHandled = preventImpreciseLineStartClick(event, this.element);
        }, true);

        // a drag in inline HTML selects its text, to copy it: Chrome won't put the selection's end
        // inside such a read-only island, so the drag is made here, Chrome's own one prevented
        this.element.addEventListener("mousedown", (event: MouseEvent & { target: HTMLElement }) => {
            const island = event.target.closest?.("[data-type='html-inline'][contenteditable='false']") as HTMLElement;
            if (event.button !== 0 || event.altKey || event.shiftKey || isCtrl(event) || !island) {
                return;
            }
            const anchor = textPositionAt(island, event.clientX, event.clientY);
            if (!anchor) {
                return;
            }
            event.preventDefault();
            this.element.focus({ preventScroll: true });
            getSelection().setBaseAndExtent(anchor.node, anchor.offset, anchor.node, anchor.offset);
            const onMove = (moveEvent: MouseEvent) => {
                const rect = island.getBoundingClientRect();
                const inside = moveEvent.clientX >= rect.left && moveEvent.clientX <= rect.right &&
                    moveEvent.clientY >= rect.top && moveEvent.clientY <= rect.bottom;
                const focus = inside ? textPositionAt(island, moveEvent.clientX, moveEvent.clientY) : (() => {
                    const caret = document.caretRangeFromPoint(moveEvent.clientX, moveEvent.clientY);
                    return caret && this.element.contains(caret.startContainer)
                        ? { node: caret.startContainer, offset: caret.startOffset } : null;
                })();
                if (focus) {
                    getSelection().setBaseAndExtent(anchor.node, anchor.offset, focus.node, focus.offset);
                }
            };
            const onUp = () => {
                document.removeEventListener("mousemove", onMove);
                document.removeEventListener("mouseup", onUp);
                // a click without a drag: the caret goes after the HTML, where it can type
                if (getSelection().isCollapsed && island.isConnected) {
                    const range = document.createRange();
                    range.setStartAfter(island);
                    range.collapse(true);
                    setSelectionFocus(range);
                }
            };
            document.addEventListener("mousemove", onMove);
            document.addEventListener("mouseup", onUp);
        });

        this.element.addEventListener("mouseup", (event: MouseEvent) => {
            if (this.impreciseLineClickHandled) {
                event.preventDefault();
                this.impreciseLineClickHandled = false;
            }
        }, true);

        this.element.addEventListener("click", (event: MouseEvent & { target: HTMLElement }) => {
            if (event.target.tagName === "INPUT") {
                const checkElement = event.target as HTMLInputElement;
                if (checkElement.checked) {
                    checkElement.setAttribute("checked", "checked");
                } else {
                    checkElement.removeAttribute("checked");
                }
                this.preventInput = true;
                afterRenderEvent(vditor);
                return;
            }

            // HTML: Alt+click opens its editor; a click follows a link in it (util/linkClick.ts, the
            // click going on to it) and does nothing else, like on text
            if (event.altKey) {
                if (handleHtmlEditorClick(vditor, event)) {
                    clickToc(event, vditor);
                    return;
                }
            } else if (isHtmlContentClick(event.target)) {
                // an HTML block takes no caret, and the one left where it was would type there:
                // it goes beside the block, which shows the block's marker (updateActiveHeadingMarker.ts)
                // (not after a drag: the text selected in the block stays selected, to be copied)
                const htmlBlock = event.target.closest("[data-type='html-block']");
                if (htmlBlock?.parentElement === this.element && !hasClosestByMatchTag(event.target, "A")
                    && getSelection().isCollapsed) {
                    const blockRange = document.createRange();
                    blockRange.setStartAfter(htmlBlock);
                    blockRange.collapse(true);
                    setSelectionFocus(blockRange);
                }
                highlightToolbarWYSIWYG(vditor);
                clickToc(event, vditor);
                return;
            }

            if (handleFrontMatterEditorClick(vditor, event)) {
                clickToc(event, vditor);
                return;
            }

            if (event.target.tagName === "IMG" &&
                !event.target.parentElement.classList.contains("vditor-wysiwyg__preview")) {
                if (event.target.getAttribute("data-type") === "link-ref") {
                    genLinkRefPopover(vditor, event.target);
                } else {
                    genImagePopover(event, vditor);
                }
                return;
            }

            const range = getEditorRange(vditor);
            if (event.target.isEqualNode(this.element) && this.element.lastElementChild && range.collapsed) {
                const lastRect = this.element.lastElementChild.getBoundingClientRect();
                if (event.y > lastRect.top + lastRect.height) {
                    if (this.element.lastElementChild.tagName === "P" &&
                        this.element.lastElementChild.textContent.trim().replace(Constants.ZWSP, "") === "") {
                        range.selectNodeContents(this.element.lastElementChild);
                        range.collapse(false);
                    } else {
                        this.element.insertAdjacentHTML("beforeend",
                            `<p data-block="0">${Constants.ZWSP}<wbr></p>`);
                        setRangeByWbr(this.element, range);
                    }
                }
            }

            const cmBlock = (event.target as HTMLElement).closest?.(
                "[data-type='code-block'], [data-type='math-block']",
            ) as HTMLElement;
            if (isCmCodeBlock(cmBlock)) {
                if (!isInsideCodeMirror(event.target) && !isInsideCodeBlockChrome(event.target)) {
                    highlightToolbarWYSIWYG(vditor);
                    focusWysiwygCodeBlock(cmBlock, vditor);
                }
                clickToc(event, vditor);
                return;
            }

            let previewElement = hasClosestByClassName(event.target, "vditor-wysiwyg__preview");
            if (!previewElement) {
                previewElement =
                    hasClosestByClassName(getEditorRange(vditor).startContainer, "vditor-wysiwyg__preview");
            }
            if (previewElement) {
                const blockElement = previewElement.closest(
                    "[data-type='code-block'], [data-type='math-block']",
                ) as HTMLElement;
                if (isSpecialPreviewBlock(blockElement)) {
                    focusWysiwygCodeBlock(blockElement, vditor);
                    highlightToolbarWYSIWYG(vditor);
                    clickToc(event, vditor);
                    return;
                }
            }

            // a link's popup opens on Alt+click; a click follows the link (util/linkClick.ts)
            if (event.altKey) {
                const linkRefElement = hasClosestByAttribute(event.target, "data-type", "link-ref");
                if (linkRefElement) {
                    genLinkRefPopover(vditor, linkRefElement as HTMLElement);
                } else {
                    const aElement = hasClosestByMatchTag(event.target, "A");
                    if (aElement) {
                        genAPopover(vditor, aElement as HTMLElement);
                        focusLinkPopoverHrefEnd(vditor);
                    }
                }
            }

            highlightToolbarWYSIWYG(vditor);

            if (range.toString() === "") {
                expandMarkerWithMathSync(range, vditor);
            } else {
                setTimeout(() => {
                    expandMarkerWithMathSync(getEditorRange(vditor), vditor);
                });
            }

            // After a click the caret lands in the preview area, so expand the code block (special-language blocks only)
            if (previewElement) {
                const blockElement = previewElement.closest(
                    "[data-type='code-block'], [data-type='math-block']",
                ) as HTMLElement;
                if (!focusWysiwygCodeBlock(blockElement, vditor)) {
                    showCode(previewElement, vditor);
                }
            }

            clickToc(event, vditor);
        });

        this.element.addEventListener("keyup", (event: KeyboardEvent & { target: HTMLElement }) => {
            if (event.isComposing || isCtrl(event)) {
                return;
            }
            if (isInsideCodeMirror(event.target) || isInsideCodeBlockChrome(event.target)) {
                return;
            }
            if ((event.key === "Backspace" || event.key === "Delete") &&
                vditor.wysiwyg.element.innerHTML !== "" && vditor.wysiwyg.element.childNodes.length === 1 &&
                vditor.wysiwyg.element.firstElementChild && vditor.wysiwyg.element.firstElementChild.tagName === "P"
                && vditor.wysiwyg.element.firstElementChild.childElementCount === 0
                && (vditor.wysiwyg.element.textContent === "" || vditor.wysiwyg.element.textContent === "\n")) {
                // Show the placeholder when empty
                vditor.wysiwyg.element.innerHTML = "";
            }
            const range = getEditorRange(vditor);
            if (event.key === "Backspace") {
                // firefox headings https://github.com/Vanessa219/vditor/issues/211
                if (isFirefox() && range.startContainer.textContent === "\n" && range.startOffset === 1) {
                    range.startContainer.textContent = "";
                }
            }

            // Not wrapped in a block element
            modifyPre(vditor, range);

            if (event.key.indexOf("Arrow") > -1) {
                expandMarkerWithMathSync(range, vditor);
            }

            scheduleHighlightToolbar(vditor);

            if (event.key !== "ArrowDown" && event.key !== "ArrowRight" && event.key !== "Backspace"
                && event.key !== "ArrowLeft" && event.key !== "ArrowUp") {
                return;
            }

            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                vditor.hint.render(vditor);
            }

            // Handle arrow keys and delete when reaching a block preview
            let previewElement = hasClosestByClassName(range.startContainer, "vditor-wysiwyg__preview");
            if (!previewElement && range.startContainer.nodeType !== 3 && range.startOffset > 0) {
                // Deleting before a table reaches a code block
                const blockRenderElement = range.startContainer as HTMLElement;
                if (blockRenderElement.classList.contains("vditor-wysiwyg__block")) {
                    previewElement = blockRenderElement.lastElementChild as HTMLElement;
                }
            }
            if (!previewElement) {
                return;
            }
            const blockElement = previewElement.closest(
                "[data-type='code-block'], [data-type='math-block']",
            ) as HTMLElement;
            if (blockElement && (isSpecialBlock(blockElement) || isCmCodeBlock(blockElement))) {
                if (event.key === "ArrowDown" || event.key === "ArrowRight") {
                    focusWysiwygCodeBlock(blockElement, vditor, true);
                } else if (event.key === "ArrowUp" || event.key === "ArrowLeft" || event.key === "Backspace") {
                    focusWysiwygCodeBlock(blockElement, vditor, false);
                }
                event.preventDefault();
                return;
            }

            const previousElement = previewElement.previousElementSibling as HTMLElement;
            if (previousElement.style.display === "none") {
                if (event.key === "ArrowDown" || event.key === "ArrowRight") {
                    showCode(previewElement, vditor);
                } else {
                    showCode(previewElement, vditor, false);
                }
                return;
            }

            let codeElement = previewElement.previousElementSibling as HTMLElement;
            if (codeElement.tagName === "PRE") {
                codeElement = codeElement.firstElementChild as HTMLElement;
            }

            if (event.key === "ArrowDown" || event.key === "ArrowRight") {
                const blockRenderElement = previewElement.parentElement;
                let nextNode = getRenderElementNextNode(blockRenderElement) as HTMLElement;
                if (nextNode && nextNode.nodeType !== 3) {
                    const nextRenderElement = nextNode.querySelector(".vditor-wysiwyg__preview") as HTMLElement;
                    if (nextRenderElement) {
                        const nextBlock = nextRenderElement.closest(
                            "[data-type='code-block'], [data-type='math-block']",
                        ) as HTMLElement;
                        if (!focusWysiwygCodeBlock(nextBlock, vditor)) {
                            showCode(nextRenderElement, vditor);
                        }
                        return;
                    }
                }
                if (nextNode.nodeType === 3) {
                    while (nextNode.textContent.length === 0 && nextNode.nextSibling) {
                        nextNode = nextNode.nextSibling as HTMLElement;
                    }
                    range.setStart(nextNode, 1);
                } else {
                    range.setStart(nextNode.firstChild, 0);
                }
            } else {
                range.selectNodeContents(codeElement);
                range.collapse(false);
            }
        });
    }
}

/**
 * The text position under a point in an element, between the characters nearest to it: what
 * caretRangeFromPoint gives, which in the editor never points inside read-only HTML.
 */
const textPositionAt = (element: HTMLElement, x: number, y: number): { node: Text, offset: number } | null => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let last: { node: Text, offset: number } | null = null;
    for (let node = walker.nextNode() as Text; node; node = walker.nextNode() as Text) {
        for (let i = 0; i < node.length; i++) {
            range.setStart(node, i);
            range.setEnd(node, i + 1);
            const rect = range.getBoundingClientRect();
            if (y < rect.top || y > rect.bottom) {
                continue;
            }
            if (x < rect.left + rect.width / 2) {
                return { node, offset: i };
            }
            last = { node, offset: i + 1 };
        }
    }
    return last;
};

const buildCopiedCodeHTML = (sourceCodeElement: HTMLElement, text: string, wrapPre: boolean) => {
    const codeElement = document.createElement("code");
    codeElement.className = sourceCodeElement.className;
    codeElement.textContent = text;
    for (const name of sourceCodeElement.getAttributeNames()) {
        if (name === "class") {
            continue;
        }
        const value = sourceCodeElement.getAttribute(name);
        if (value !== null) {
            codeElement.setAttribute(name, value);
        }
    }
    if (!wrapPre) {
        return codeElement.outerHTML;
    }

    const preElement = document.createElement("pre");
    preElement.appendChild(codeElement);
    return preElement.outerHTML;
};

export { WYSIWYG };
