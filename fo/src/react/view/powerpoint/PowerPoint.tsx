import { Alert, Layout, Tooltip } from "antd";
import { PPTXViewer } from "pptxviewjs";
import { useCallback, useEffect, useRef, useState } from "react";
import { handler, useDocumentLoading } from "../../util/vscode";
import { getConfigs } from "../../util/vscodeConfig";
import { loadOfficeBuffer } from "../../util/loadOfficeContent";
import { $t, getLanguage } from "../../i18n/i18nConfig.ts";
import { loadMasterImages } from "./masterImages";
import { renderTextLayer, selectTextLayer, textRecorder } from "./textLayer";
import './PowerPoint.css';

const { Sider, Content } = Layout;

// drawn at twice the narrowest sidebar's size: still sharp when the sidebar is widened
const THUMB_WIDTH = 384;
const THUMB_HEIGHT = 216;
/** the sidebar's width: the narrowest it can be dragged to, and where it starts */
const SIDER_WIDTH = 220;
const SIDER_MAX_WIDTH = 480;
const SIDER_KEY_STEP = 16;
/** dragged narrower than this, the sidebar closes on release (foss-office.presentation.sidebar off), as VS Code's own side bar does */
const SIDER_HIDE_WIDTH = SIDER_WIDTH / 2;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const WHEEL_NAV_INTERVAL_MS = 300;
const WHEEL_ZOOM_BASE = 1.004;
const PINCH_ZOOM_GAIN = 2.5;

/** The sidebar's width, kept between its narrowest and the widest the window allows. */
function clampSiderWidth(width: number): number {
    const max = Math.max(SIDER_WIDTH, Math.min(SIDER_MAX_WIDTH, window.innerWidth * 0.6));
    return Math.round(Math.min(max, Math.max(SIDER_WIDTH, width)));
}

async function waitForCanvasContainer(wrap: HTMLElement): Promise<{ width: number; height: number }> {
    for (let i = 0; i < 60; i++) {
        const width = wrap.clientWidth;
        const height = wrap.clientHeight;
        if (width > 0 && height > 0) {
            return { width, height };
        }
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    }
    return { width: wrap.clientWidth, height: wrap.clientHeight };
}

function applyCanvasSize(canvas: HTMLCanvasElement, width: number, height: number) {
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
}

function clampPan(
    x: number,
    y: number,
    zoomLevel: number,
    wrap: HTMLElement,
    canvas: HTMLCanvasElement,
) {
    if (zoomLevel <= 1) {
        return { x: 0, y: 0 };
    }
    const wrapW = wrap.clientWidth;
    const wrapH = wrap.clientHeight;
    const baseW = parseFloat(canvas.style.width) || canvas.clientWidth;
    const baseH = parseFloat(canvas.style.height) || canvas.clientHeight;
    const maxX = Math.max(0, (baseW * zoomLevel - wrapW) / 2);
    const maxY = Math.max(0, (baseH * zoomLevel - wrapH) / 2);
    return {
        x: Math.min(maxX, Math.max(-maxX, x)),
        y: Math.min(maxY, Math.max(-maxY, y)),
    };
}

function getStageTransform(zoom: number, pan: { x: number; y: number }) {
    if (zoom === 1 && pan.x === 0 && pan.y === 0) {
        return undefined;
    }
    return `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`;
}

type RenderQueue = <T>(task: () => Promise<T>) => Promise<T>;

/**
 * destroy() alone keeps the slide images: revoke their blob URLs, and drop the globals the
 * library sets for charts, which would keep the old deck in memory.
 */
const MAX_CANVAS_PIXELS = 8192;

/** Render resolution of the slide canvas (device pixels per CSS pixel). */
function setRenderPixelRatio(viewer: PPTXViewer, ratio: number) {
    const wrapper = (viewer as unknown as { processor?: Record<string, any> }).processor;
    for (const target of [wrapper, wrapper?.processor]) {
        if (typeof target?.setPixelRatio === 'function') {
            target.setPixelRatio(ratio);
        } else if (target?.renderContext) {
            target.renderContext.pixelRatio = ratio;
        }
    }
}

function disposeViewer(viewer: PPTXViewer) {
    const processor = (viewer as unknown as { processor?: unknown }).processor;
    try {
        (viewer as unknown as { clearCaches?: () => void }).clearCaches?.();
    } catch {
        // already torn down
    }
    viewer.destroy();
    const globals = window as unknown as { currentProcessor?: { processor?: unknown }; currentZipData?: unknown };
    if (processor && globals.currentProcessor?.processor === processor) {
        delete globals.currentProcessor;
        delete globals.currentZipData;
    }
}

/** 0:42, 12:05, 1:02:09 */
function formatElapsed(seconds: number): string {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor(seconds / 60) % 60;
    const s = String(seconds % 60).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** How long the current slide has been shown: mounted again (key) for each slide. */
function SlideTimer() {
    const [start] = useState(() => Date.now());
    const [now, setNow] = useState(start);
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);
    return <span className="ppt-slide-timer">{formatElapsed(Math.floor((now - start) / 1000))}</span>;
}

const pad = (value: number) => String(value).padStart(2, '0');
const CLOCK_TOKENS: Record<string, (date: Date) => string> = {
    HH: date => pad(date.getHours()),
    H: date => String(date.getHours()),
    hh: date => pad(date.getHours() % 12 || 12),
    h: date => String(date.getHours() % 12 || 12),
    mm: date => pad(date.getMinutes()),
    ss: date => pad(date.getSeconds()),
    A: date => (date.getHours() < 12 ? 'AM' : 'PM'),
    a: date => (date.getHours() < 12 ? 'am' : 'pm'),
};

/**
 * The time of day: with the foss-office.presentation.clockFormat pattern (HH:mm, h:mm A...; text
 * in [brackets] kept as is), or for `auto` hours and minutes as the VS Code language writes them.
 */
function formatClock(date: Date, pattern: string, language: string): string {
    if (!pattern.trim() || pattern === 'auto') return date.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' });
    return pattern.replace(/\[([^\]]*)\]|HH|H|hh|h|mm|ss|A|a/g, (token, literal?: string) =>
        literal ?? CLOCK_TOKENS[token](date));
}

function Clock() {
    const [now, setNow] = useState(() => new Date());
    const [pattern, setPattern] = useState<string>(() => getConfigs()?.presentationClockFormat ?? 'auto');
    useEffect(() => {
        // every second, so that the minute changes on time
        const timer = setInterval(() => setNow(new Date()), 1000);
        handler.on('presentationClockFormat', (value: unknown) => setPattern(typeof value === 'string' ? value : 'auto'));
        return () => clearInterval(timer);
    }, []);
    return <span className="ppt-clock">{formatClock(now, pattern, getLanguage())}</span>;
}

/**
 * The slide is fitted into the 16:9 canvas: crop to the drawn area, so a 4:3 deck has no bands
 * (transparent bands turn black in a JPEG), and paint it on white.
 */
function thumbnailDataUrl(canvas: HTMLCanvasElement): string {
    const context = canvas.getContext('2d');
    const { width, height } = canvas;
    let left = width;
    let top = height;
    let right = -1;
    let bottom = -1;
    if (context) {
        const { data } = context.getImageData(0, 0, width, height);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (data[(y * width + x) * 4 + 3] === 0) continue;
                if (x < left) left = x;
                if (x > right) right = x;
                if (y < top) top = y;
                if (y > bottom) bottom = y;
            }
        }
    }
    if (right < left || bottom < top) {
        left = 0;
        top = 0;
        right = width - 1;
        bottom = height - 1;
    }
    const cropped = document.createElement('canvas');
    cropped.width = right - left + 1;
    cropped.height = bottom - top + 1;
    const target = cropped.getContext('2d');
    if (!target) return canvas.toDataURL('image/jpeg', 0.85);
    target.fillStyle = '#ffffff';
    target.fillRect(0, 0, cropped.width, cropped.height);
    target.drawImage(canvas, left, top, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height);
    return cropped.toDataURL('image/jpeg', 0.85);
}

/** Each thumbnail is its own queued render, so slide changes are drawn in between. */
async function generateThumbnails(viewer: PPTXViewer, count: number, queueRender: RenderQueue, isCurrent: () => boolean): Promise<string[]> {
    const offscreen = document.createElement('canvas');
    offscreen.width = THUMB_WIDTH;
    offscreen.height = THUMB_HEIGHT;
    const urls: string[] = [];
    for (let i = 0; i < count && isCurrent(); i++) {
        urls.push(await queueRender(async () => {
            const context = offscreen.getContext('2d');
            context?.clearRect(0, 0, offscreen.width, offscreen.height);
            await viewer.renderSlide(i, offscreen);
            return thumbnailDataUrl(offscreen);
        }));
    }
    return urls;
}

export default function PowerPoint() {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const canvasWrapRef = useRef<HTMLDivElement>(null);
    // the slide's text, transparent and selectable over the canvas (textLayer.ts)
    const textLayerRef = useRef<HTMLDivElement>(null);
    const mainPanelRef = useRef<HTMLDivElement>(null);
    const thumbListRef = useRef<HTMLDivElement>(null);
    const viewerRef = useRef<PPTXViewer | null>(null);
    // pptxviewjs draws every canvas with one shared drawing state: renders must never overlap
    const renderQueueRef = useRef<Promise<unknown>>(Promise.resolve());
    // the slide shown, ours: the viewer's own index moves while thumbnails are drawn
    const currentIndexRef = useRef(0);
    // `open` can arrive again while a deck loads: only the latest load may touch the view
    const loadGenerationRef = useRef(0);
    const thumbRefs = useRef<(HTMLDivElement | null)[]>([]);
    const wheelNavLockRef = useRef(0);
    const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null);
    const zoomRef = useRef(1);
    const panRef = useRef({ x: 0, y: 0 });
    const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);
    const touchPanRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);
    const [loading, setLoading] = useState(true);
    const [thumbsLoading, setThumbsLoading] = useState(false);
    // until the first slide is drawn: `loading` ends earlier, so the canvas can be sized
    const [firstSlidePending, setFirstSlidePending] = useState(true);
    useDocumentLoading(loading || firstSlidePending);
    const [error, setError] = useState<string | null>(null);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [slideCount, setSlideCount] = useState(0);
    const [thumbnails, setThumbnails] = useState<string[]>([]);
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [dragging, setDragging] = useState(false);
    const [siderWidth, setSiderWidth] = useState(SIDER_WIDTH);
    const [resizingSider, setResizingSider] = useState(false);
    // dragged below SIDER_HIDE_WIDTH: drawn closed, closed for good when the drag ends there
    const [hidingSider, setHidingSider] = useState(false);
    // the sidebar off, its edge dragged right past SIDER_HIDE_WIDTH: drawn open, open for good when the drag ends there
    const [revealingSider, setRevealingSider] = useState(false);
    const siderRevealRef = useRef<{ startX: number } | null>(null);
    // foss-office.presentation.sidebar: off, no slide side bar and no thumbnails drawn
    const [sidebar, setSidebar] = useState<boolean>(() => getConfigs()?.presentationSidebar !== false);
    // shown: on, or being dragged open
    const showSider = sidebar || revealingSider;
    const sidebarRef = useRef(sidebar);
    // the load (loadGenerationRef) whose thumbnails were drawn or are being drawn: drawn once per deck
    const thumbsGenerationRef = useRef(-1);
    const siderResizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
    useEffect(() => {
        zoomRef.current = zoom;
    }, [zoom]);


    useEffect(() => {
        panRef.current = pan;
    }, [pan]);

    const resetView = useCallback(() => {
        setZoom(1);
        setPan({ x: 0, y: 0 });
    }, []);

    const applyPan = useCallback((x: number, y: number, zoomLevel = zoomRef.current) => {
        const wrap = canvasWrapRef.current;
        const canvas = canvasRef.current;
        if (!wrap || !canvas) {
            return;
        }
        setPan(clampPan(x, y, zoomLevel, wrap, canvas));
    }, []);

    const setZoomLevel = useCallback((value: number | ((prev: number) => number)) => {
        setZoom(prev => {
            const next = typeof value === 'function' ? value(prev) : value;
            const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
            if (clamped <= 1) {
                setPan({ x: 0, y: 0 });
            } else {
                const wrap = canvasWrapRef.current;
                const canvas = canvasRef.current;
                if (wrap && canvas) {
                    setPan(current => clampPan(current.x, current.y, clamped, wrap, canvas));
                }
            }
            return clamped;
        });
    }, []);

    const syncCanvasSize = useCallback(() => {
        const canvas = canvasRef.current;
        const wrap = canvasWrapRef.current;
        if (!canvas || !wrap) {
            return false;
        }
        const width = wrap.clientWidth;
        const height = wrap.clientHeight;
        if (width <= 0 || height <= 0) {
            return false;
        }
        applyCanvasSize(canvas, width, height);
        return true;
    }, []);

    const queueRender = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
        const run = renderQueueRef.current.then(task, task);
        renderQueueRef.current = run.catch(() => undefined);
        return run;
    }, []);

    const rerenderSlide = useCallback(() => queueRender(async () => {
        const viewer = viewerRef.current;
        const canvas = canvasRef.current;
        if (!viewer || !canvas || !syncCanvasSize()) {
            return;
        }
        const recorder = textRecorder(canvas);
        recorder?.start();
        try {
            await viewer.goToSlide(currentIndexRef.current, canvas);
        } finally {
            const runs = recorder?.stop() ?? [];
            if (textLayerRef.current) renderTextLayer(textLayerRef.current, canvas, runs);
        }
    }), [queueRender, syncCanvasSize]);

    // zoom is a CSS scale: draw the slide again at the zoomed resolution so it stays sharp
    useEffect(() => {
        const timer = setTimeout(() => {
            const viewer = viewerRef.current;
            const canvas = canvasRef.current;
            if (!viewer || !canvas) return;
            const cssWidth = parseFloat(canvas.style.width) || canvas.clientWidth || 1;
            const wanted = (window.devicePixelRatio || 1) * Math.max(1, zoom);
            setRenderPixelRatio(viewer, Math.min(wanted, MAX_CANVAS_PIXELS / cssWidth));
            void rerenderSlide();
        }, 150);
        return () => clearTimeout(timer);
    }, [zoom, rerenderSlide]);

    const selectSlide = useCallback(async (index: number) => {
        const viewer = viewerRef.current;
        if (!viewer || index < 0 || index >= viewer.getSlideCount()) {
            return;
        }
        // set at once, so that quick arrow presses move from the last requested slide
        currentIndexRef.current = index;
        setCurrentIndex(index);
        resetView();
        await rerenderSlide();
    }, [rerenderSlide, resetView]);

    /** Draws the side bar's thumbnails of the deck loaded, then the slide the user is on again. */
    const drawThumbnails = useCallback(async (viewer: PPTXViewer, isCurrent: () => boolean) => {
        if (thumbsGenerationRef.current === loadGenerationRef.current) return;
        thumbsGenerationRef.current = loadGenerationRef.current;
        setThumbsLoading(true);
        try {
            const urls = await generateThumbnails(viewer, viewer.getSlideCount(), queueRender, isCurrent);
            if (!isCurrent()) return;
            setThumbnails(urls);
            // the slide the user is on now, not the one shown when loading started
            await rerenderSlide();
        } finally {
            if (isCurrent()) setThumbsLoading(false);
        }
    }, [queueRender, rerenderSlide]);

    const loadPresentation = useCallback(async (payload: { path?: string; buffer?: number[]; error?: string }) => {
        const generation = ++loadGenerationRef.current;
        const isCurrent = () => generation === loadGenerationRef.current;
        setLoading(true);
        setFirstSlidePending(true);
        setThumbsLoading(false);
        setError(null);
        setThumbnails([]);
        textLayerRef.current?.replaceChildren();
        setCurrentIndex(0);
        setSlideCount(0);
        resetView();
        // destroyed once its queued renders are done, never in the middle of one
        const previous = viewerRef.current;
        viewerRef.current = null;
        if (previous) void queueRender(async () => disposeViewer(previous));

        let viewer: PPTXViewer | null = null;
        try {
            const buffer = await loadOfficeBuffer(payload);
            const canvas = canvasRef.current;
            const wrap = canvasWrapRef.current;
            if (!canvas || !wrap || !isCurrent()) {
                if (isCurrent()) setFirstSlidePending(false);
                return;
            }

            setLoading(false);
            await waitForCanvasContainer(wrap);
            if (!isCurrent()) return;
            applyCanvasSize(canvas, wrap.clientWidth, wrap.clientHeight);

            const created = new PPTXViewer({
                canvas,
                slideSizeMode: 'fit',
                backgroundColor: '#ffffff',
            });
            viewer = created;
            await queueRender(async () => {
                if (!isCurrent()) return;
                await created.loadFile(buffer);
                await loadMasterImages(created);
                await created.render(canvas);
            });
            if (!isCurrent()) {
                void queueRender(async () => disposeViewer(created));
                return;
            }

            const count = viewer.getSlideCount();
            currentIndexRef.current = viewer.getCurrentSlideIndex();
            viewerRef.current = viewer;
            setSlideCount(count);
            setCurrentIndex(currentIndexRef.current);
            setFirstSlidePending(false);

            if (sidebarRef.current) await drawThumbnails(viewer, isCurrent);
        } catch (e) {
            // a load replaced by a newer one doesn't report errors over the new deck
            if (!isCurrent()) return;
            setError(e instanceof Error ? e.message : $t('presentation.failedLoad'));
            setLoading(false);
            setFirstSlidePending(false);
        } finally {
            if (isCurrent()) setThumbsLoading(false);
        }
    }, [resetView, queueRender, drawThumbnails]);

    useEffect(() => {
        handler.on('open', (payload) => {
            loadPresentation(payload);
        }).emit('init');

        return () => {
            if (viewerRef.current) disposeViewer(viewerRef.current);
        };
    }, [loadPresentation]);

    useEffect(() => {
        handler.on('presentationSidebar', (value: unknown) => setSidebar(value !== false));
    }, []);

    // the "Navigation" section of VS Code's Explorer (src/provider/navigationView.ts): the slides,
    // the current one marked; a click on one there shows it. It lists them also with
    // foss-office.presentation.sidebar off, when the viewer has no slide list of its own
    useEffect(() => {
        handler.emit('navigation', slideCount > 0
            ? { kind: 'slide', count: slideCount, current: currentIndexRef.current }
            : undefined);
    }, [slideCount]);
    useEffect(() => {
        if (slideCount > 0) handler.emit('navigationCurrent', currentIndex);
    }, [currentIndex, slideCount]);
    useEffect(() => {
        handler.on('navigationReveal', (index: number) => { void selectSlide(Number(index)); });
    }, [selectSlide]);

    // turned on after the deck was loaded without it (or being dragged open): draw the thumbnails now
    useEffect(() => {
        sidebarRef.current = showSider;
        const viewer = viewerRef.current;
        if (!showSider || !viewer || slideCount === 0) return;
        const generation = loadGenerationRef.current;
        void drawThumbnails(viewer, () => generation === loadGenerationRef.current).catch(() => undefined);
    }, [showSider, slideCount, drawThumbnails]);

    /** The sidebar shown for good from its hidden edge: foss-office.presentation.sidebar turned on. */
    const revealSider = useCallback(() => {
        setRevealingSider(false);
        setSidebar(true);
        handler.emit('presentationSidebarOn');
    }, []);

    useEffect(() => {
        const onResize = () => setSiderWidth(width => clampSiderWidth(width));
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    useEffect(() => {
        thumbRefs.current[currentIndex]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [currentIndex, thumbnails]);

    useEffect(() => {
        const onKeyDown = async (e: KeyboardEvent) => {
            const viewer = viewerRef.current;
            if (!viewer || loading) {
                return;
            }
            if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'a' && textLayerRef.current) {
                e.preventDefault();
                selectTextLayer(textLayerRef.current);
                return;
            }
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') {
                e.preventDefault();
                const next = Math.min(currentIndexRef.current + 1, viewer.getSlideCount() - 1);
                await selectSlide(next);
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
                e.preventDefault();
                const prev = Math.max(currentIndexRef.current - 1, 0);
                await selectSlide(prev);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [loading, selectSlide]);

    useEffect(() => {
        if (loading || slideCount === 0) {
            return;
        }
        requestAnimationFrame(() => {
            rerenderSlide();
        });
    }, [loading, slideCount, rerenderSlide]);

    useEffect(() => {
        const el = canvasWrapRef.current;
        if (!el) {
            return;
        }
        let timeout: ReturnType<typeof setTimeout>;
        const observer = new ResizeObserver(() => {
            clearTimeout(timeout);
            timeout = setTimeout(() => {
                rerenderSlide();
            }, 100);
        });
        observer.observe(el);
        return () => {
            clearTimeout(timeout);
            observer.disconnect();
        };
    }, [rerenderSlide]);

    useEffect(() => {
        const el = mainPanelRef.current;
        if (!el) {
            return;
        }

        const getTouchDistance = (touches: TouchList) => {
            const dx = touches[0].clientX - touches[1].clientX;
            const dy = touches[0].clientY - touches[1].clientY;
            return Math.hypot(dx, dy);
        };

        const isRightPanelEvent = (target: EventTarget | null) => {
            if (!(target instanceof Node)) {
                return false;
            }
            const thumbList = thumbListRef.current;
            if (thumbList?.contains(target)) {
                return false;
            }
            return el.contains(target);
        };

        const onWheel = (e: WheelEvent) => {
            if (!isRightPanelEvent(e.target) || loading) {
                return;
            }
            const viewer = viewerRef.current;
            if (!viewer) {
                return;
            }

            // Trackpad pinch / ctrl+wheel → zoom
            if (e.ctrlKey) {
                e.preventDefault();
                const factor = Math.pow(WHEEL_ZOOM_BASE, -e.deltaY);
                setZoomLevel(value => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value * factor)));
                return;
            }

            // When zoomed in, scroll wheel pans vertically
            if (zoomRef.current > 1) {
                e.preventDefault();
                applyPan(panRef.current.x, panRef.current.y - e.deltaY);
                return;
            }

            // Mouse wheel / two-finger scroll → change slide
            e.preventDefault();
            const now = Date.now();
            if (now - wheelNavLockRef.current < WHEEL_NAV_INTERVAL_MS) {
                return;
            }
            wheelNavLockRef.current = now;

            const current = currentIndexRef.current;
            if (e.deltaY > 0) {
                void selectSlide(Math.min(current + 1, viewer.getSlideCount() - 1));
            } else if (e.deltaY < 0) {
                void selectSlide(Math.max(current - 1, 0));
            }
        };

        const onTouchStart = (e: TouchEvent) => {
            if (!isRightPanelEvent(e.target) || e.touches.length !== 2) {
                return;
            }
            pinchStartRef.current = {
                distance: getTouchDistance(e.touches),
                zoom: zoomRef.current,
            };
        };

        const onTouchMove = (e: TouchEvent) => {
            const pinchStart = pinchStartRef.current;
            if (!pinchStart || e.touches.length !== 2) {
                return;
            }
            if (!isRightPanelEvent(e.target)) {
                return;
            }
            e.preventDefault();
            const distance = getTouchDistance(e.touches);
            if (pinchStart.distance <= 0) {
                return;
            }
            const ratio = distance / pinchStart.distance;
            const nextZoom = pinchStart.zoom * (1 + (ratio - 1) * PINCH_ZOOM_GAIN);
            setZoomLevel(nextZoom);
        };

        const onTouchEnd = (e: TouchEvent) => {
            if (e.touches.length < 2) {
                pinchStartRef.current = null;
            }
            if (e.touches.length === 0) {
                touchPanRef.current = null;
            }
        };

        el.addEventListener('wheel', onWheel, { passive: false });
        el.addEventListener('touchstart', onTouchStart, { passive: true });
        el.addEventListener('touchmove', onTouchMove, { passive: false });
        el.addEventListener('touchend', onTouchEnd);
        el.addEventListener('touchcancel', onTouchEnd);
        return () => {
            el.removeEventListener('wheel', onWheel);
            el.removeEventListener('touchstart', onTouchStart);
            el.removeEventListener('touchmove', onTouchMove);
            el.removeEventListener('touchend', onTouchEnd);
            el.removeEventListener('touchcancel', onTouchEnd);
        };
    }, [loading, selectSlide, applyPan, setZoomLevel]);

    useEffect(() => {
        const el = canvasWrapRef.current;
        if (!el) {
            return;
        }

        const onMouseDown = (e: MouseEvent) => {
            // a drag that starts on text selects it instead of panning
            const onText = e.target instanceof Element && textLayerRef.current?.contains(e.target) && e.target !== textLayerRef.current;
            if (zoomRef.current <= 1 || e.button !== 0 || onText) {
                return;
            }
            e.preventDefault();
            dragRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                panX: panRef.current.x,
                panY: panRef.current.y,
            };
            setDragging(true);
        };

        const onMouseMove = (e: MouseEvent) => {
            const drag = dragRef.current;
            if (!drag) {
                return;
            }
            e.preventDefault();
            applyPan(
                drag.panX + e.clientX - drag.startX,
                drag.panY + e.clientY - drag.startY,
            );
        };

        const endDrag = () => {
            dragRef.current = null;
            setDragging(false);
        };

        const onTouchStart = (e: TouchEvent) => {
            if (zoomRef.current <= 1 || e.touches.length !== 1 || pinchStartRef.current) {
                return;
            }
            touchPanRef.current = {
                startX: e.touches[0].clientX,
                startY: e.touches[0].clientY,
                panX: panRef.current.x,
                panY: panRef.current.y,
            };
        };

        const onTouchMove = (e: TouchEvent) => {
            const touchPan = touchPanRef.current;
            if (!touchPan || e.touches.length !== 1 || pinchStartRef.current) {
                return;
            }
            e.preventDefault();
            applyPan(
                touchPan.panX + e.touches[0].clientX - touchPan.startX,
                touchPan.panY + e.touches[0].clientY - touchPan.startY,
            );
        };

        const onTouchEnd = () => {
            touchPanRef.current = null;
        };

        el.addEventListener('mousedown', onMouseDown);
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', endDrag);
        el.addEventListener('touchstart', onTouchStart, { passive: true });
        el.addEventListener('touchmove', onTouchMove, { passive: false });
        el.addEventListener('touchend', onTouchEnd);
        el.addEventListener('touchcancel', onTouchEnd);
        return () => {
            el.removeEventListener('mousedown', onMouseDown);
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', endDrag);
            el.removeEventListener('touchstart', onTouchStart);
            el.removeEventListener('touchmove', onTouchMove);
            el.removeEventListener('touchend', onTouchEnd);
            el.removeEventListener('touchcancel', onTouchEnd);
        };
    }, [applyPan]);

    useEffect(() => {
        if (zoom <= 1) {
            return;
        }
        const wrap = canvasWrapRef.current;
        const canvas = canvasRef.current;
        if (!wrap || !canvas) {
            return;
        }
        setPan(current => clampPan(current.x, current.y, zoom, wrap, canvas));
    }, [zoom]);

    return (
        <>
            {error && <Alert type="error" message={error} showIcon style={{ margin: 16 }} />}
            <Layout className={`ppt-viewer office-viewer-themed${resizingSider ? ' is-resizing-sider' : ''}`}>
                <Layout className="ppt-body">
                    {/* the sidebar off: its edge at the viewer's left, dragged right (or the right arrow
                        once focused) to show it, at its narrowest at least */}
                    {!sidebar && <Tooltip
                        title={$t('presentation.showSidebar')}
                        placement="right"
                        mouseEnterDelay={0.3}
                        open={resizingSider ? false : undefined}
                    >
                        <div
                            className="ppt-sider-reveal"
                            role="separator"
                            aria-orientation="vertical"
                            aria-label={$t('presentation.showSidebar')}
                            tabIndex={0}
                            onPointerDown={event => {
                                if (event.button !== 0) return;
                                event.currentTarget.setPointerCapture(event.pointerId);
                                siderRevealRef.current = { startX: event.clientX };
                                setResizingSider(true);
                            }}
                            onPointerMove={event => {
                                const start = siderRevealRef.current;
                                if (!start) return;
                                const width = event.clientX - start.startX;
                                setRevealingSider(width >= SIDER_HIDE_WIDTH);
                                setSiderWidth(clampSiderWidth(width));
                            }}
                            onPointerUp={() => {
                                siderRevealRef.current = null;
                                setResizingSider(false);
                                if (revealingSider) revealSider();
                            }}
                            onPointerCancel={() => {
                                siderRevealRef.current = null;
                                setResizingSider(false);
                                setRevealingSider(false);
                            }}
                            onKeyDown={event => {
                                if (event.key !== 'ArrowRight' && event.key !== 'Enter') return;
                                event.preventDefault();
                                event.stopPropagation();
                                setSiderWidth(SIDER_WIDTH);
                                revealSider();
                            }}
                        />
                    </Tooltip>}
                    {/* no Cut/Copy/Paste menu on a right-click in the thumbnails: nothing there to edit */}
                    {showSider && <Sider
                        width={hidingSider ? 0 : siderWidth}
                        className={`ppt-thumbnails${hidingSider ? ' is-hiding' : ''}`}
                        data-vscode-context='{"preventDefaultContextMenuItems": true}'
                        onContextMenu={event => event.preventDefault()}
                    >
                        <div className="ppt-thumbnails-inner">
                            <div className="ppt-thumbnails-list" ref={thumbListRef}>
                                {slideCount > 0 && thumbnails.length === 0 && thumbsLoading && (
                                    Array.from({ length: Math.min(slideCount, 8) }, (_, i) => (
                                        <div key={i} className="ppt-thumb">
                                            <div className="ppt-thumb-placeholder" />
                                        </div>
                                    ))
                                )}
                                {thumbnails.map((url, index) => (
                                    <div
                                        key={index}
                                        ref={el => { thumbRefs.current[index] = el; }}
                                        className={`ppt-thumb${index === currentIndex ? ' is-active' : ''}`}
                                        onClick={() => selectSlide(index)}
                                    >
                                        <img src={url} alt={$t('presentation.slide', { number: index + 1 })} draggable={false} />
                                        <span className="ppt-thumb-num">{index + 1}</span>
                                    </div>
                                ))}
                            </div>
                            <div className="ppt-thumbnails-footer">
                                {/* back to 0:00 on each slide, and on each deck (slideCount is 0 while it loads) */}
                                <span className="ppt-footer-start">{slideCount > 0 && <SlideTimer key={currentIndex} />}</span>
                                <Clock />
                                <span className="ppt-thumbnails-status">
                                    {slideCount > 0
                                        ? $t('presentation.status', { number: currentIndex + 1, count: slideCount })
                                        : $t('presentation.slides')}
                                    {slideCount > 0 && zoom !== 1 && ` · ${Math.round(zoom * 100)}%`}
                                    {thumbsLoading && ` · ${$t('presentation.loadingThumbnails')}`}
                                </span>
                            </div>
                        </div>
                        {/* the sidebar's right edge: drag it, or the arrow keys once focused, to resize */}
                        <div
                            className="ppt-sider-resizer"
                            role="separator"
                            aria-orientation="vertical"
                            aria-valuemin={SIDER_WIDTH}
                            aria-valuemax={SIDER_MAX_WIDTH}
                            aria-valuenow={siderWidth}
                            tabIndex={0}
                            onPointerDown={event => {
                                // not cancelled: that would cancel the double-click too (is-resizing-sider
                                // keeps the text from being selected)
                                if (event.button !== 0) return;
                                event.currentTarget.setPointerCapture(event.pointerId);
                                siderResizeRef.current = { startX: event.clientX, startWidth: siderWidth };
                                setResizingSider(true);
                            }}
                            onPointerMove={event => {
                                const start = siderResizeRef.current;
                                if (!start) return;
                                const width = start.startWidth + event.clientX - start.startX;
                                setHidingSider(width < SIDER_HIDE_WIDTH);
                                setSiderWidth(clampSiderWidth(width));
                            }}
                            onPointerUp={() => {
                                siderResizeRef.current = null;
                                setResizingSider(false);
                                if (!hidingSider) return;
                                // released narrower than SIDER_HIDE_WIDTH: closed, and the setting turned off
                                setHidingSider(false);
                                setSiderWidth(SIDER_WIDTH);
                                setSidebar(false);
                                handler.emit('presentationSidebarOff');
                            }}
                            onPointerCancel={() => {
                                siderResizeRef.current = null;
                                setResizingSider(false);
                                setHidingSider(false);
                            }}
                            onDoubleClick={() => setSiderWidth(SIDER_WIDTH)}
                            onKeyDown={event => {
                                const next = {
                                    ArrowLeft: siderWidth - SIDER_KEY_STEP,
                                    ArrowRight: siderWidth + SIDER_KEY_STEP,
                                    Home: SIDER_WIDTH,
                                    End: SIDER_MAX_WIDTH,
                                }[event.key];
                                if (next === undefined) return;
                                // not the slide change the arrows otherwise make (window keydown)
                                event.preventDefault();
                                event.stopPropagation();
                                setSiderWidth(clampSiderWidth(next));
                            }}
                        />
                    </Sider>}
                    <Content className="ppt-main" ref={mainPanelRef}>
                        <div
                            className={`ppt-main-canvas${zoom > 1 ? ' is-pannable' : ''}${dragging ? ' is-dragging' : ''}`}
                            ref={canvasWrapRef}
                        >
                            <div
                                className="ppt-canvas-stage"
                                style={{ transform: getStageTransform(zoom, pan) }}
                            >
                                <canvas ref={canvasRef} id="ppt-canvas" />
                                <div ref={textLayerRef} className="ppt-text-layer" />
                            </div>
                        </div>
                    </Content>
                </Layout>
            </Layout>
        </>
    );
}
