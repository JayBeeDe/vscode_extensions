import { canvasWrap, codeEl, outputEl } from '../editor/dom';
import { modalBackdrop } from '../items/modal';
import { renaming } from '../items/rename';

// Zoom, pan, fit-to-view
export let zoomScale = 1;
export const fit = { hasFittedOnce: false, refitRequested: false, fitOwed: false };
// refitRequested: the next render frames the diagram (file loaded)
// fitOwed: a fit was skipped while the canvas had no size
const ZOOM_MIN = 0.2, ZOOM_MAX = 4;
const ZOOM_STEP_PCT = 10; // -/+ buttons and Ctrl+-/+
// Lower = slower/finer wheel & pinch zoom. 0.0025 ≈ ~10% per notch wheel
// tick, and very gentle for high-resolution trackpad pinch events.
const ZOOM_SENSITIVITY = 0.0025;
const zoomLevelEl = document.getElementById('zoom-level') as HTMLInputElement;
let zoomTyping = false;     // the zoom field holds a value not applied yet

// Pan/zoom state: the inner is translated by (panX,panY) then scaled. We drive
// everything with one transform so fit/center math is exact and predictable.
let panX = 0, panY = 0;

function getSvgSize() {
  const svg = outputEl.querySelector('svg');
  if (!svg) return null;
  // Intrinsic size from viewBox (unaffected by current scale/constraints);
  // fall back to width/height attrs or the bounding box.
  const vb = svg.viewBox && svg.viewBox.baseVal;
  if (vb && vb.width && vb.height) return { w: vb.width, h: vb.height, svg };
  const wAttr = parseFloat(svg.getAttribute('width'));
  const hAttr = parseFloat(svg.getAttribute('height'));
  if (wAttr && hAttr) return { w: wAttr, h: hAttr, svg };
  const r = svg.getBoundingClientRect();
  return { w: r.width, h: r.height, svg };
}

// Cheap path: only the transform string. Called many times per second
// during pan/zoom drags — must do zero layout reads and minimal DOM writes.
let _zoomedClassSet = false;
function applyTransform() {
  if (!_zoomedClassSet) {
    outputEl.classList.add('zoomed');
    outputEl.style.transformOrigin = '0 0';
    _zoomedClassSet = true;
  }
  outputEl.style.transform =
    `translate(${panX}px, ${panY}px) scale(${zoomScale})`;
}

function zoomPercent() { return Math.round(zoomScale * 100); }

export function applyZoom() {
  applyTransform();
  if (!zoomTyping) {
    const pct = String(zoomPercent());
    if (zoomLevelEl.value !== pct) zoomLevelEl.value = pct;
  }
}

// Center the diagram in the visible canvas at the current zoom.
function centerInView() {
  const s = getSvgSize();
  if (!s) return;
  const cw = canvasWrap.clientWidth;
  const ch = canvasWrap.clientHeight;
  panX = (cw - s.w * zoomScale) / 2;
  panY = (ch - s.h * zoomScale) / 2;
  canvasWrap.scrollTo(0, 0);
  applyZoom();
}

// Zoom keeping a screen point fixed (cursor for wheel, center for buttons).
function setZoom(next, pivotClientX?, pivotClientY?) {
  zoomTyping = false;
  const clamped = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
  if (Math.abs(clamped - zoomScale) < 1e-4) return;
  const rect = canvasWrap.getBoundingClientRect();
  const px = (pivotClientX == null ? rect.width  / 2 : pivotClientX - rect.left);
  const py = (pivotClientY == null ? rect.height / 2 : pivotClientY - rect.top);
  // Content coord under the pivot before zoom.
  const cx = (px - panX) / zoomScale;
  const cy = (py - panY) / zoomScale;
  zoomScale = clamped;
  // Solve pan so that same content coord stays under the pivot.
  panX = px - cx * zoomScale;
  panY = py - cy * zoomScale;
  applyZoom();
}

// Go to the next multiple of 10% in that direction: 47% gives 50% or 40%, and
// 50% gives 60% or 40%.
function zoomIn() {
  applyZoomInput();
  setZoom((Math.floor(zoomPercent() / ZOOM_STEP_PCT) + 1) * ZOOM_STEP_PCT / 100);
}
function zoomOut() {
  applyZoomInput();
  setZoom((Math.ceil(zoomPercent() / ZOOM_STEP_PCT) - 1) * ZOOM_STEP_PCT / 100);
}
function zoomReset() { zoomTyping = false; zoomScale = 1; centerInView(); }

// Zoom field: whole percents, kept within the limits by setZoom. Anything that
// is not a number puts the current zoom back.
function applyZoomInput() {
  if (!zoomTyping) return;
  const typed = /^\s*(\d+(?:[.,]\d+)?)\s*%?\s*$/.exec(zoomLevelEl.value);
  if (typed) setZoom(Math.round(parseFloat(typed[1].replace(',', '.'))) / 100);
  zoomTyping = false;
  applyZoom();
}
zoomLevelEl.addEventListener('input', () => { zoomTyping = true; });
zoomLevelEl.addEventListener('blur', applyZoomInput);
// First click selects the whole value, ready to be typed over.
zoomLevelEl.addEventListener('mousedown', (e) => {
  if (document.activeElement === zoomLevelEl) return;
  e.preventDefault();
  zoomLevelEl.focus();
  zoomLevelEl.select();
});
zoomLevelEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    applyZoomInput();
    zoomLevelEl.blur();
  } else if (e.key === 'Escape') {
    zoomTyping = false;
    applyZoom();
    zoomLevelEl.blur();
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault();
    applyZoomInput();
    setZoom((zoomPercent() + (e.key === 'ArrowUp' ? 1 : -1)) / 100);
    zoomLevelEl.select();
  } else if (e.key === ' ') {
    e.preventDefault();
    e.stopPropagation(); // not the Space-to-pan shortcut
  }
});

// Fit: scale so the whole diagram fills the canvas (with margin), then center.
export function fitToView() {
  const s = getSvgSize();
  if (!s || !s.w || !s.h) return;
  const pad = 48;
  const cw = canvasWrap.clientWidth  - pad;
  const ch = canvasWrap.clientHeight - pad;
  const fit = Math.min(cw / s.w, ch / s.h);
  zoomScale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, fit));
  centerInView();
}

// The same for a diagram just drawn, which must not be seen moving to its place.
export function fitAtOnce() {
  const animated = !outputEl.classList.contains('dragging');
  outputEl.classList.add('dragging');
  fitToView();
  if (!animated) return;
  void outputEl.offsetWidth;   // applied before the animation is back
  outputEl.classList.remove('dragging');
}

document.getElementById('zoom-in-btn').addEventListener('click', () => zoomIn());
document.getElementById('zoom-out-btn').addEventListener('click', () => zoomOut());
document.getElementById('fit-btn').addEventListener('click', () => fitToView());
document.getElementById('center-btn').addEventListener('click', () => centerInView());

// Ctrl/Cmd + wheel to zoom toward the cursor; plain wheel scrolls normally.
// While the wheel/trackpad is actively firing we want the snappy
// no-transition behavior; a short idle timer restores the smooth ease
// afterward (so button clicks still animate).
let _wheelIdleTimer: any = 0;
function _wheelActive() {
  outputEl.classList.add('dragging');
  clearTimeout(_wheelIdleTimer);
  _wheelIdleTimer = setTimeout(() => {
    outputEl.classList.remove('dragging');
  }, 140);
}

let _wheelRaf = 0, _wheelPan = null;
function _flushWheelPan() {
  _wheelRaf = 0;
  if (!_wheelPan) return;
  panX -= _wheelPan.dx;
  panY -= _wheelPan.dy;
  _wheelPan = null;
  applyTransform();
}

canvasWrap.addEventListener('wheel', (e) => {
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault();
    _wheelActive();
    // Proportional zoom: scale by an amount tied to the actual scroll delta
    // rather than a fixed step, so trackpad pinches and fine wheel ticks feel
    // gradual instead of jumping 20% each event. ZOOM_SENSITIVITY is small;
    // the delta is clamped so a fast flick can't lurch.
    const d = Math.max(-40, Math.min(40, e.deltaY));
    const factor = Math.exp(-d * ZOOM_SENSITIVITY);
    setZoom(zoomScale * factor, e.clientX, e.clientY);
  } else {
    // Plain wheel / trackpad pans the diagram (no scrollbars in this model).
    e.preventDefault();
    _wheelActive();
    if (_wheelPan) { _wheelPan.dx += e.deltaX; _wheelPan.dy += e.deltaY; }
    else _wheelPan = { dx: e.deltaX, dy: e.deltaY };
    if (!_wheelRaf) _wheelRaf = requestAnimationFrame(_flushWheelPan);
  }
}, { passive: false });

// Panning is an explicit mode: turn on the hand tool, then click-drag.
// Middle-mouse and Space-drag remain as always-available shortcuts.
let handTool = false;
let panning = false, panStart = null;

const handBtn = document.getElementById('hand-btn');
function setHandTool(on) {
  handTool = on;
  handBtn.classList.toggle('active', on);
  canvasWrap.classList.toggle('hand-tool', on);
}
handBtn.addEventListener('click', () => setHandTool(!handTool));

canvasWrap.addEventListener('mousedown', (e) => {
  if ((e.target as Element).closest('#syntax-error-link')) return;
  const panMode = handTool || spaceHeld;
  if (e.button === 1 || (e.button === 0 && panMode)) {
    panning = true;
    canvasWrap.classList.add('panning');
    outputEl.classList.add('dragging');   // disable CSS transition while dragging
    panStart = { x: e.clientX, y: e.clientY, px: panX, py: panY };
    e.preventDefault();
    e.stopPropagation();   // block node/edge drag handlers while panning
  }
}, true);                  // capture phase: runs before child handlers

// Pan is rAF-throttled: mousemove can fire 120+/sec but we only need one
// transform write per displayed frame (~60fps). We stash the latest pointer
// position and flush once per animation frame.
let _panRaf = 0, _panLatest = null;
function _flushPan() {
  _panRaf = 0;
  if (!panning || !_panLatest) return;
  panX = panStart.px + (_panLatest.x - panStart.x);
  panY = panStart.py + (_panLatest.y - panStart.y);
  applyTransform();        // cheap path: no % readout, no layout reads
}
document.addEventListener('mousemove', (e) => {
  if (!panning) return;
  _panLatest = { x: e.clientX, y: e.clientY };
  if (!_panRaf) _panRaf = requestAnimationFrame(_flushPan);
}, { passive: true });
document.addEventListener('mouseup', () => {
  if (!panning) return;
  panning = false;
  canvasWrap.classList.remove('panning');
  outputEl.classList.remove('dragging');
  if (_panRaf) { cancelAnimationFrame(_panRaf); _panRaf = 0; }
  _panLatest = null;
});

let spaceHeld = false;
document.addEventListener('keydown', (e) => {
  const typing = document.activeElement === codeEl || renaming ||
                 (modalBackdrop && !modalBackdrop.hidden);
  if (e.code === 'Space' && !typing && !spaceHeld) {
    spaceHeld = true;
    canvasWrap.classList.add('hand-tool');   // momentary pan cursor
  }
  if ((e.ctrlKey || e.metaKey) && !typing) {
    // Not + and -: VS Code zooms its window with them.
    if (e.key === '0') { e.preventDefault(); zoomReset(); }
  }
});
document.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    spaceHeld = false;
    // Only drop the cursor class if the persistent hand tool isn't on.
    if (!handTool) canvasWrap.classList.remove('hand-tool');
  }
});
// Bridge API: the next render frames and centers the diagram, as on a first
// render. Called when the code is loaded from a file.
export function requestRefit() { fit.refitRequested = true; }
// Reframe the diagram whenever the canvas changes size. Coming back to a hidden
// tab is not a resize: the zoom and pan are kept if the size is the same.
if (typeof ResizeObserver === 'function') {
  let fittedW = canvasWrap.clientWidth, fittedH = canvasWrap.clientHeight;
  let resizeIdleTimer: any = 0;
  new ResizeObserver(() => {
    const w = canvasWrap.clientWidth, h = canvasWrap.clientHeight;
    if (!w || !h || (!fit.fitOwed && w === fittedW && h === fittedH)) return;
    fittedW = w; fittedH = h;
    fit.fitOwed = false;
    if (!getSvgSize()) {
      // Syntax error, nothing to frame: the render that fixes it will.
      if (fit.hasFittedOnce) fit.refitRequested = true;
      return;
    }
    // Follow the resize at once, without the zoom animation.
    outputEl.classList.add('dragging');
    clearTimeout(resizeIdleTimer);
    resizeIdleTimer = setTimeout(() => {
      if (!panning) outputEl.classList.remove('dragging');
    }, 140);
    fitToView();
  }).observe(canvasWrap);
}
