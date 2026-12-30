import { $t } from '../i18n';
import { hexToHsv, hsvToHex, normalizeHex } from './colors';

// Color popup of the edit modal: saturation / brightness area, hue slider and
// hex field. One at a time.
export let colorPopup = null;   // { el, button }

export function closeColorPopup() {
  if (!colorPopup) return;
  const { el, button } = colorPopup;
  colorPopup = null;
  el.remove();
  button.setAttribute('aria-expanded', 'false');
}

export function openColorPopup(button, onPick) {
  closeColorPopup();
  const hsv = hexToHsv(button.value);
  const make = (tag, cls, props?): any =>
    Object.assign(document.createElement(tag), { className: cls }, props);

  const el = make('div', 'color-popup');
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', $t('colors.picker'));
  const area = make('div', 'color-area', { tabIndex: 0 });
  area.setAttribute('role', 'slider');
  area.setAttribute('aria-label', $t('colors.area'));
  const thumb = make('div', 'color-thumb');
  area.appendChild(thumb);
  const hue = make('input', 'color-hue', { type: 'range', min: 0, max: 360, step: 1 });
  hue.setAttribute('aria-label', $t('colors.hue'));
  const hexInput = make('input', 'color-hex', {
    type: 'text', maxLength: 7, spellcheck: false, autocomplete: 'off',
  });
  hexInput.setAttribute('aria-label', $t('colors.hex'));
  el.append(area, hue, hexInput);

  function show() {
    const hex = hsvToHex(hsv);
    area.style.setProperty('--hue', hsv.h);
    thumb.style.left = hsv.s * 100 + '%';
    thumb.style.top = (1 - hsv.v) * 100 + '%';
    area.setAttribute('aria-valuenow', Math.round(hsv.s * 100));
    area.setAttribute('aria-valuetext', $t('colors.areaValue', {
      saturation: Math.round(hsv.s * 100), brightness: Math.round(hsv.v * 100),
    }));
    hue.value = hsv.h;
    if (document.activeElement !== hexInput) hexInput.value = hex;
    return hex;
  }
  const pick = () => onPick(show());
  const clamp01 = (n) => Math.min(1, Math.max(0, n));
  function setHex(hex) {
    const next = hexToHsv(hex);
    if (!next.s) next.h = hsv.h;   // a gray has no hue: keep the slider still
    Object.assign(hsv, next);
    show();
    onPick(hex);
  }

  function pickAt(e) {
    const r = area.getBoundingClientRect();
    hsv.s = clamp01((e.clientX - r.left) / r.width);
    hsv.v = clamp01(1 - (e.clientY - r.top) / r.height);
    pick();
  }
  area.addEventListener('pointerdown', (e) => {
    area.setPointerCapture(e.pointerId);
    pickAt(e);
  });
  area.addEventListener('pointermove', (e) => {
    if (area.hasPointerCapture(e.pointerId)) pickAt(e);
  });
  area.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    if (e.key === 'ArrowLeft') hsv.s = clamp01(hsv.s - step);
    else if (e.key === 'ArrowRight') hsv.s = clamp01(hsv.s + step);
    else if (e.key === 'ArrowUp') hsv.v = clamp01(hsv.v + step);
    else if (e.key === 'ArrowDown') hsv.v = clamp01(hsv.v - step);
    else return;
    e.preventDefault();
    pick();
  });
  hue.addEventListener('input', () => { hsv.h = Number(hue.value); pick(); });
  hexInput.addEventListener('input', () => {
    // Three digits may be the start of six: they only count once confirmed.
    const hex = normalizeHex(hexInput.value);
    if (hex && hexInput.value.replace('#', '').trim().length === 6) setHex(hex);
  });
  hexInput.addEventListener('change', () => {
    const hex = normalizeHex(hexInput.value);
    if (hex) setHex(hex);
    hexInput.value = hsvToHex(hsv);
  });
  // Escape and Enter close the popup, not the modal.
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' && e.key !== 'Enter') return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Enter') e.target.blur();   // confirms a typed value
    closeColorPopup();
    button.focus();
  });

  colorPopup = { el, button };
  button.setAttribute('aria-expanded', 'true');
  button.closest('.modal-backdrop, .side-bar').appendChild(el);
  show();
  // Above the button, or below when there is no room, always inside the window.
  const b = button.getBoundingClientRect();
  const h = el.offsetHeight, above = b.top - 6 - h;
  const top = above < 8 ? b.bottom + 6 : above;
  el.style.top = Math.max(8, Math.min(top, innerHeight - 8 - h)) + 'px';
  el.style.left = Math.max(8, Math.min(b.left, innerWidth - 8 - el.offsetWidth)) + 'px';
  area.focus({ preventScroll: true });
}
document.addEventListener('mousedown', (e) => {
  if (colorPopup && !colorPopup.el.contains(e.target) &&
      !colorPopup.button.contains(e.target)) closeColorPopup();
}, true);
window.addEventListener('resize', closeColorPopup);
document.addEventListener('scroll', (e) => {   // it would not follow its button
  if (colorPopup && !colorPopup.el.contains(e.target)) closeColorPopup();
}, true);
