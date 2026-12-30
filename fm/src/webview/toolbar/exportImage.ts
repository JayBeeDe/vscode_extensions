import { codeEl, outputEl } from '../editor/dom';
import { $t } from '../i18n';
import { vscode } from '../vscodeApi';

// The diagram as saved: without the "+" buttons and shape pickers, which only
// the page's styles hide.
function cleanSvg(svg) {
  const clone = svg.cloneNode(true);
  clone.querySelectorAll('.mv-node-overlay').forEach(el => el.remove());
  clone.querySelectorAll('.item-selected').forEach(el => el.classList.remove('item-selected'));
  return clone;
}

// Outside VS Code, the browser downloads the image.
function downloadSvg() {
  const svg = outputEl.querySelector('svg');
  if (!svg) return;
  const blob = new Blob([cleanSvg(svg).outerHTML], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'diagram.svg';
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function downloadPng() {
  const svg = outputEl.querySelector('svg');
  if (!svg) return;
  const xml = new XMLSerializer().serializeToString(cleanSvg(svg));
  const svg64 = btoa(unescape(encodeURIComponent(xml)));
  const img = new Image();
  img.onload = () => {
    const bbox = svg.getBoundingClientRect();
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = bbox.width * scale;
    canvas.height = bbox.height * scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = getComputedStyle(document.body).backgroundColor || '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'diagram.png';
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    }, 'image/png');
  };
  img.src = 'data:image/svg+xml;base64,' + svg64;
}

// VS Code blocks downloads in webviews: the extension host gets the image, and
// opens a native Save dialog, see service/imageExport.ts.

// Pull a human-readable title out of the diagram code, if one exists.
// Mermaid supports `--- title: ... ---` YAML frontmatter and a bare
// `title Foo` line in gantt / sequence / journey diagrams.
function findDiagramTitle(code) {
  if (!code) return '';
  const fm = /^\s*---\s*\n([\s\S]*?)\n---\s*(?:\n|$)/.exec(code);
  if (fm) {
    const tm = /(^|\n)\s*title\s*:\s*(.+?)\s*(?=\n|$)/.exec(fm[1]);
    if (tm) return tm[2].replace(/^['"]|['"]$/g, '').trim();
  }
  const lines = code.split('\n');
  for (let i = 0; i < lines.length && i < 25; i++) {
    const m = /^\s*title\s+(.+?)\s*$/i.exec(lines[i]);
    if (m) return m[1].replace(/^['"]|['"]$/g, '').trim();
  }
  return '';
}

function currentTitle() {
  return findDiagramTitle(codeEl.value);
}

function sendSvg() {
  const svg = outputEl.querySelector('svg');
  if (!svg) return;
  // outerHTML strips namespaces because the node lives in an HTML
  // document; clone + XMLSerializer produces a valid standalone SVG.
  const clone = cleanSvg(svg);
  if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  if (!clone.getAttribute('xmlns:xlink')) clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  const bbox = svg.getBoundingClientRect();
  if (!clone.getAttribute('width') && bbox.width) clone.setAttribute('width', String(Math.round(bbox.width)));
  if (!clone.getAttribute('height') && bbox.height) clone.setAttribute('height', String(Math.round(bbox.height)));
  const xml = new XMLSerializer().serializeToString(clone);
  const doc = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n' + xml;
  vscode.postMessage({
    type: 'saveFile',
    mimeType: 'image/svg+xml',
    title: currentTitle(),
    data: doc,
    isBase64: false,
  });
}

function sendPng() {
  const svg = outputEl.querySelector('svg');
  if (!svg) return;
  const xml = new XMLSerializer().serializeToString(cleanSvg(svg));
  const svg64 = btoa(unescape(encodeURIComponent(xml)));
  const img = new Image();
  img.onload = () => {
    const bbox = svg.getBoundingClientRect();
    const scale = 2;
    const w = Math.max(1, Math.round((bbox.width || svg.clientWidth || 800) * scale));
    const h = Math.max(1, Math.round((bbox.height || svg.clientHeight || 600) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = getComputedStyle(document.body).backgroundColor || '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    let dataUrl;
    try { dataUrl = canvas.toDataURL('image/png'); }
    catch (e) {
      vscode.postMessage({ type: 'saveError', message: $t('image.tainted', { error: e.message }) });
      return;
    }
    const b64 = (dataUrl.split(',')[1] || '');
    vscode.postMessage({
      type: 'saveFile',
      mimeType: 'image/png',
      title: currentTitle(),
      data: b64,
      isBase64: true,
    });
  };
  img.onerror = () => {
    vscode.postMessage({ type: 'saveError', message: $t('image.failed') });
  };
  img.src = 'data:image/svg+xml;base64,' + svg64;
}

document.getElementById('download-svg-btn').addEventListener('click', vscode ? sendSvg : downloadSvg);
document.getElementById('download-png-btn').addEventListener('click', vscode ? sendPng : downloadPng);
