// Curated default palette shown below the picker: blues, greens, yellow, reds,
// purple, gray and black. In VS Code, the colorPalette setting replaces
// it; its default in package.json is this same list.
const MAX_PALETTE_COLORS = 10;
export let colorPalette = [
  '#cfe3ff', '#4285f4', '#d1f0d3', '#34a853', '#ffc107',
  '#fcc5c5', '#ef5350', '#9c27b0', '#9e9e9e', '#000000',
];

// Bridge API: use the colors of the setting, those that are not #rgb or
// #rrggbb left out and the first 10 kept, in an edit dialog already open too.
export function setColorPalette(colors) {
  if (!Array.isArray(colors)) return;
  colorPalette = [...new Set(colors.map(normalizeHex).filter(Boolean))]
    .slice(0, MAX_PALETTE_COLORS);
  document.querySelectorAll('.palette-section').forEach((el: any) => el.refresh());
}

// In-memory list of colors the user has applied during this editor
// session, most-recent first. Seeded from the chart's existing colors each
// time an item is described, see describeItem().
export let recentColors = [];
export function setRecentColors(colors) { recentColors = colors; }

export function normalizeHex(s) {
  if (!s) return null;
  const clean = String(s).trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(clean)) {
    return '#' + clean[0]+clean[0]+clean[1]+clean[1]+clean[2]+clean[2];
  }
  if (/^[0-9a-f]{6}$/.test(clean)) return '#' + clean;
  return null;
}

// Scan the Mermaid source for any hex color literals (style / linkStyle /
// classDef declarations). Returns unique, normalised #rrggbb values.
export function extractColorsFromCode(code) {
  const out = [];
  const seen = new Set();
  const re = /#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/g;
  let m;
  while ((m = re.exec(code)) !== null) {
    const hex = normalizeHex(m[1]);
    if (hex && !seen.has(hex)) { seen.add(hex); out.push(hex); }
  }
  return out;
}

export const MAX_RECENT_COLORS = 14;
export function addRecentColor(hex) {
  const norm = normalizeHex(hex);
  if (!norm) return;
  const idx = recentColors.indexOf(norm);
  if (idx !== -1) recentColors.splice(idx, 1);
  recentColors.unshift(norm);
  if (recentColors.length > MAX_RECENT_COLORS) {
    recentColors.length = MAX_RECENT_COLORS;
  }
}

export function hexToHsv(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return { h: h * 60, s: max ? d / max : 0, v: max };
}
export function hsvToHex({ h, s, v }) {
  const channel = (n) => {
    const k = (n + h / 60) % 6;
    const c = v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return '#' + channel(5) + channel(3) + channel(1);
}
