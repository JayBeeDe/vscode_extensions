import * as vscode from 'vscode';
import { i18n } from './i18n';

// Strip filesystem-hostile characters and collapse runs of whitespace/dashes
// so a title like "User → API: GET /items" becomes "User-API-GET-items".
function sanitizeForFilename(s, maxLen?) {
  if (!s) return '';
  return String(s)
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ')
    .replace(/[–—]/g, '-')
    .replace(/[^\w.\-]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[.\-]+|[.\-]+$/g, '')
    .slice(0, maxLen || 60);
}

export const fileNameOf = (uri: vscode.Uri) => uri.path.slice(uri.path.lastIndexOf('/') + 1);

// The user's home folder, or undefined in VS Code for the web.
function homeFolder() {
  const env = (globalThis as any).process?.env;
  const home = env?.HOME || env?.USERPROFILE;
  return home ? vscode.Uri.file(home) : undefined;
}

// Compose a default filename (no extension): join the file's base with a
// diagram's title when provided.
function composeBaseName(document, hint) {
  const t = sanitizeForFilename(hint || '');
  if (!document.isUntitled) {
    const file = fileNameOf(document.uri);
    const base = sanitizeForFilename(file.replace(/(?<=.)\.[^.]*$/, '')) || 'diagram';
    return t ? `${base}-${t}` : base;
  }
  return t || 'diagram';
}

// Host-side handler for the bridge's `saveFile` message: SVG/PNG payloads
// from the webview are written to disk via a native Save dialog because
// programmatic `<a download>` of blob: URLs is blocked inside VSCode webviews.
export async function handleSaveFile(msg, document) {
  const mimeType = typeof msg.mimeType === 'string' ? msg.mimeType : 'application/octet-stream';
  const ext =
    mimeType === 'image/svg+xml' ? 'svg'
    : mimeType === 'image/png'   ? 'png'
    : 'bin';
  const baseName = composeBaseName(document, String(msg.title || '').trim());
  const fileName = `${baseName}.${ext}`;

  // Default save location: same folder as the source file when we know it,
  // otherwise the first workspace folder, otherwise $HOME (none on the web).
  let baseDir;
  if (!document.isUntitled) baseDir = vscode.Uri.joinPath(document.uri, '..');
  if (!baseDir) {
    const ws = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
    baseDir = ws ? ws.uri : homeFolder();
  }
  const defaultUri = baseDir ? vscode.Uri.joinPath(baseDir, fileName) : vscode.Uri.from({ scheme: 'untitled', path: `/${fileName}` });
  const filters =
    mimeType === 'image/svg+xml' ? { [i18n('export.svgFilter')]: ['svg'] }
    : mimeType === 'image/png'   ? { [i18n('export.pngFilter')]: ['png'] }
    : undefined;
  const target = await vscode.window.showSaveDialog({ defaultUri, filters, saveLabel: i18n('export.saveLabel') });
  if (!target) return;
  try {
    const buf = msg.isBase64
      ? Uint8Array.from(atob(String(msg.data || '')), (c) => c.charCodeAt(0))
      : new TextEncoder().encode(String(msg.data || ''));
    await vscode.workspace.fs.writeFile(target, buf);
    vscode.window.setStatusBarMessage(
      i18n('export.done', { file: fileNameOf(target) }),
      3000
    );
  } catch (err) {
    vscode.window.showErrorMessage(
      i18n('export.failed', { error: err && err.message ? err.message : String(err) })
    );
  }
}
