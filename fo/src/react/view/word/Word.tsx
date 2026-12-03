import { Alert } from "antd";
import { setGoogleFontsEnabled } from "@eigenpal/docx-editor-core";
import { collectHeadings, type HeadingInfo } from "@eigenpal/docx-editor-core/utils";
import { DocxEditor, type DocxEditorRef } from "@eigenpal/docx-editor-react";
import "@eigenpal/docx-editor-react/styles.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { beginDocumentSaving, cancelDocumentSaving, handler, onSaveRequest, useDocumentLoading } from "../../util/vscode";
import { type ThemeSetting, toThemeSetting, useTheme } from "../../util/theme";
import { getConfigs } from "../../util/vscodeConfig";
import { loadOfficeBuffer } from "../../util/loadOfficeContent";
import { $t, getLanguage, getSection } from "../../i18n/i18nConfig.ts";
import { LANGUAGES } from "../../../i18n/index.ts";
import DocumentMenuButtons from "./DocumentMenuButtons";
import { isAlternativeRedo, useBlockedShortcuts } from "../../util/blockedShortcuts";
import "./Word.css";

// the editor's toolbar, menus and dialogs: the `document` section of i18n/<language>.json.
// _lang picks the plural rules: English ones while the language has no strings of its own,
// or Japanese rules would give "1 replies"
const EDITOR_STRINGS = {
    ...getSection("document"),
    _lang: "document" in LANGUAGES[getLanguage()] ? getLanguage() : "en",
};

// foss-office.document.googleFonts: when off, the editor never asks Google Fonts for an equivalent
// of a document's fonts (Carlito for Calibri…), installed fonts are used instead. Set before any
// document is loaded: the library reads it when it loads a document's fonts
setGoogleFontsEnabled(getConfigs()?.documentGoogleFonts !== false);

// no preset texts in the Watermark dialog: its dropdown only filled the text field
const WATERMARK_PRESETS: readonly string[] = [];

interface WordOpenPayload {
    path?: string;
    buffer?: number[];
    error?: string;
    readOnly?: boolean;
    fileName?: string;
    documentCacheId?: string;
    nonce?: number;
}

// shortcuts the editor hard-codes and the viewer turns off: Ctrl+= / Ctrl+Shift+= (subscript /
// superscript, still in the toolbar) and Ctrl+Shift+Z (redo is Ctrl+Y)
const isBlockedShortcut = (e: KeyboardEvent) =>
    isAlternativeRedo(e) || ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "=" || e.key === "+"));

/** how long after the last edit the headings are read again */
const OUTLINE_DELAY_MS = 300;

export default function Word() {
    const editorRef = useRef<DocxEditorRef>(null);
    const readOnlyRef = useRef(false);
    const theme = useTheme();
    useBlockedShortcuts(isBlockedShortcut);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    // the file is read, but the editor has not painted its pages yet
    const [rendering, setRendering] = useState(false);
    useDocumentLoading(loading || rendering);
    useEffect(() => {
        if (!rendering) return;
        // never keep the document hidden if the editor does not report its paint
        const timer = setTimeout(() => setRendering(false), 10000);
        return () => clearTimeout(timer);
    }, [rendering]);
    const [readOnly, setReadOnly] = useState(false);
    const [documentBuffer, setDocumentBuffer] = useState<ArrayBuffer | undefined>(undefined);
    const [documentKey, setDocumentKey] = useState("");
    const [fileName, setFileName] = useState("");
    const [commentsSidebarOpen, setCommentsSidebarOpen] = useState(false);
    const skipCommentsAutoOpenRef = useRef(true);

    // dark: the toolbars and panels take VS Code's colours (dark-palette.css when VS Code is light)
    const adaptiveColorMode = theme === "dark";
    // the pages follow foss-office.document.theme, `auto` following foss-office.theme like the toolbars
    const [pageThemeSetting, setPageThemeSetting] = useState<ThemeSetting>(() => toThemeSetting(getConfigs()?.documentTheme));
    const darkPages = (pageThemeSetting === "auto" ? theme : pageThemeSetting) === "dark";

    const emitSave = useCallback((buffer: ArrayBuffer) => {
        const bytes = new Uint8Array(buffer);
        const content: number[] = new Array(bytes.length);
        for (let i = 0; i < bytes.length; i++) {
            content[i] = bytes[i];
        }
        handler.emit("save", content);
    }, []);

    // the editor's save() already hands the buffer to onSave (emitSave): emitting it here as well
    // wrote the file twice
    const handleSave = useCallback(async () => {
        beginDocumentSaving();
        try {
            // nothing written without a buffer: no write ends the saving state
            if (!await editorRef.current?.save()) cancelDocumentSaving();
        } catch (error) {
            cancelDocumentSaving();
            throw error;
        }
    }, []);

    const loadGenerationRef = useRef(0);

    // the "File Outlines" section of VS Code's Explorer (src/provider/outlineView.ts): the headings, as
    // the editor's own outline finds them, sent once the pages are drawn and after each edit; a
    // heading's id is its number in the document
    const headingsRef = useRef<HeadingInfo[]>([]);
    const sentOutlineRef = useRef<string | null>(null);
    // the heading last selected in the "File Outlines" section, sent again with new headings
    const sentCurrentHeadingRef = useRef<string | null>(null);
    const outlineTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const sendOutline = useCallback((headings: HeadingInfo[]) => {
        headingsRef.current = headings;
        const outline = headings.map((heading, index) => ({
            id: String(index),
            title: heading.text.replace(/\s+/g, " ").trim() || "…",
            level: heading.level + 1,
        }));
        const json = JSON.stringify(outline);
        if (json === sentOutlineRef.current) return;
        sentOutlineRef.current = json;
        sentCurrentHeadingRef.current = null;
        handler.emit("outline", outline);
    }, []);
    const readOutline = useCallback(() => {
        clearTimeout(outlineTimerRef.current);
        const view = editorRef.current?.getEditorRef()?.getView();
        if (view) sendOutline(collectHeadings(view.state.doc));
    }, [sendOutline]);
    const scheduleOutline = useCallback(() => {
        clearTimeout(outlineTimerRef.current);
        outlineTimerRef.current = setTimeout(readOutline, OUTLINE_DELAY_MS);
    }, [readOutline]);

    // the "Navigation" section of VS Code's Explorer (src/provider/navigationView.ts): the pages, as
    // the editor lays them out, sent once they are drawn and after each edit, the current one (the
    // page at the middle of the view) after each scroll; a click on a page there goes to it
    // the heading at the top of the view (the last one scrolled past, else the first), selected in
    // the "File Outlines" section: read with the current page
    const readCurrentHeading = useCallback((container: HTMLElement) => {
        const headings = headingsRef.current;
        if (!headings.length) return;
        // the drawn paragraphs, by where their content starts in the document
        const blocks = [...container.querySelectorAll<HTMLElement>(".layout-page [data-pm-start]")]
            .map((element) => ({ start: Number(element.dataset.pmStart), top: element.getBoundingClientRect().top }))
            .filter((block) => Number.isFinite(block.start))
            .sort((a, b) => a.start - b.start);
        const top = container.getBoundingClientRect().top + 40;
        let current = 0;
        headings.forEach((heading, index) => {
            const block = blocks.find((item) => item.start >= heading.pmPos);
            if (block && block.top <= top) current = index;
        });
        if (String(current) === sentCurrentHeadingRef.current) return;
        sentCurrentHeadingRef.current = String(current);
        handler.emit("outlineCurrent", sentCurrentHeadingRef.current);
    }, []);
    const sentPagesRef = useRef<{ count: number; current: number } | null>(null);
    const pagesTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const readPages = useCallback(() => {
        clearTimeout(pagesTimerRef.current);
        const count = editorRef.current?.getEditorRef()?.getLayout()?.pages.length ?? 0;
        const container = document.querySelector<HTMLElement>(".docx-editor__scroll-container");
        if (!count || !container) return;
        const middle = container.getBoundingClientRect().top + container.clientHeight / 2;
        let current = 0;
        container.querySelectorAll<HTMLElement>(".layout-page").forEach((page, index) => {
            if (page.getBoundingClientRect().top <= middle) {
                const number = Number(page.dataset.pageNumber);
                current = Number.isInteger(number) && number > 0 ? number - 1 : index;
            }
        });
        current = Math.min(current, count - 1);
        const sent = sentPagesRef.current;
        if (sent?.count === count) {
            if (sent.current !== current) handler.emit("navigationCurrent", current);
        } else {
            handler.emit("navigation", { kind: "page", count, current });
        }
        sentPagesRef.current = { count, current };
        readCurrentHeading(container);
    }, [readCurrentHeading]);
    const schedulePages = useCallback((delay: number) => {
        clearTimeout(pagesTimerRef.current);
        pagesTimerRef.current = setTimeout(readPages, delay);
    }, [readPages]);

    useEffect(() => {
        // the scroll container is drawn with each document: its scrolls are caught on the way down
        const onScroll = (event: Event) => {
            if ((event.target as Element | null)?.classList?.contains("docx-editor__scroll-container")) schedulePages(100);
        };
        document.addEventListener("scroll", onScroll, { capture: true, passive: true });
        handler.on("navigationReveal", (index: number) => {
            editorRef.current?.scrollToPage(Number(index) + 1);
        });
        return () => {
            document.removeEventListener("scroll", onScroll, { capture: true });
            clearTimeout(pagesTimerRef.current);
        };
    }, [schedulePages]);

    useEffect(() => {
        handler.on("outlineReveal", (id: string) => {
            const heading = headingsRef.current[Number(id)];
            if (heading) editorRef.current?.scrollToPosition(heading.pmPos);
        });
        return () => clearTimeout(outlineTimerRef.current);
    }, []);

    const loadDocument = useCallback(async (payload: WordOpenPayload) => {
        // `open` can arrive again while a load is running: only the latest one is applied
        const generation = ++loadGenerationRef.current;
        setLoading(true);
        setRendering(false);
        setError(null);
        setDocumentBuffer(undefined);

        try {
            const fileReadOnly = payload.readOnly === true;
            readOnlyRef.current = fileReadOnly;
            setReadOnly(fileReadOnly);
            setFileName(payload.fileName ?? "");
            setDocumentKey(`${payload.documentCacheId ?? ""}-${payload.nonce ?? Date.now()}`);
            skipCommentsAutoOpenRef.current = true;
            setCommentsSidebarOpen(false);
            const buffer = await loadOfficeBuffer(payload);
            if (generation !== loadGenerationRef.current) return;
            setRendering(true);
            setDocumentBuffer(buffer);
        } catch (e) {
            if (generation !== loadGenerationRef.current) return;
            setError(e instanceof Error ? e.message : $t("document.failedLoad"));
            sendOutline([]);
            sentPagesRef.current = null;
            handler.emit("navigation", undefined);
        } finally {
            if (generation === loadGenerationRef.current) {
                setLoading(false);
            }
        }
    }, [sendOutline]);

    useEffect(() => {
        handler
            .on("open", (payload: WordOpenPayload) => {
                void loadDocument(payload);
            })
            .emit("init");
    }, [loadDocument]);

    useEffect(() => {
        handler.on("documentTheme", (value: unknown) => setPageThemeSetting(toThemeSetting(value)));
    }, []);

    useEffect(() => {
        // Ctrl+S goes through VS Code, which asks for the content
        onSaveRequest(() => handleSave());
    }, [handleSave]);

    return (
        <div className={`word-viewer${adaptiveColorMode ? " word-viewer--vscode-theme" : ""}${darkPages ? " word-viewer--dark-pages" : ""}`}>
            {error && <Alert type="error" message={error} showIcon style={{ margin: 16 }} />}
            {readOnly && !loading && !error && documentBuffer && (
                <div className="word-readonly-banner">{$t("common.readOnlyBadge")}</div>
            )}
            {documentBuffer && !loading && !error && (
                <>
                    <DocxEditor
                        key={documentKey}
                        i18n={EDITOR_STRINGS}
                        ref={editorRef}
                        className="word-editor"
                        documentBuffer={documentBuffer}
                        documentName={fileName}
                        documentNameEditable={false}
                        readOnly={readOnly}
                        {...(readOnly ? { mode: "viewing" as const } : {})}
                        commentsSidebarOpen={commentsSidebarOpen}
                        onCommentsSidebarOpenChange={(open) => {
                            if (open && skipCommentsAutoOpenRef.current) {
                                skipCommentsAutoOpenRef.current = false;
                                return;
                            }
                            setCommentsSidebarOpen(open);
                        }}
                        colorMode="light"
                        showFileOpen={false}
                        showHelpMenu={false}
                        watermarkPresets={WATERMARK_PRESETS}
                        toolbarExtra={readOnly ? undefined : (
                            <DocumentMenuButtons
                                editorRef={editorRef}
                                onSave={handleSave}
                                darkPages={darkPages}
                                onToggleDarkPages={() => handler.emit("documentTheme", darkPages ? "light" : "dark")}
                            />
                        )}
                        onChange={() => {
                            if (!readOnlyRef.current) {
                                handler.emit("change");
                            }
                            scheduleOutline();
                            schedulePages(OUTLINE_DELAY_MS);
                        }}
                        onSave={emitSave}
                        onRenderedDomContextReady={() => {
                            setRendering(false);
                            readOutline();
                            sentPagesRef.current = null;
                            readPages();
                            // the last pages can be laid out a moment later
                            schedulePages(1000);
                        }}
                        onError={() => setRendering(false)}
                    />
                </>
            )}
        </div>
    );
}
