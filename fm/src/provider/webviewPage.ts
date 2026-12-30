import * as vscode from 'vscode';
import { MessageKey, resolveLanguage, translate } from '../i18n';
import { readExtensionFile } from '../service/extensionFiles';

// The pages built from src/webview/, see build.mjs.
export function webviewRoot(context: vscode.ExtensionContext) {
  return vscode.Uri.joinPath(context.extensionUri, 'out', 'webview');
}

// Their HTML, read before a page is built: only an asynchronous read works in VS Code for the web.
const templates = new Map<string, string>();
export async function loadPage(context: vscode.ExtensionContext, name: 'editor.html' | 'sidebar.html') {
  if (!templates.has(name)) templates.set(name, await readExtensionFile(context, 'out', 'webview', name));
}

function escapeAttribute(text: string) {
  return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

// Fills the {{placeholders}} of a page: a value, or a text of the `page` section of
// i18n/<language>.json, named by its key ({{toolbar.save}}).
function buildHtml(
  context: vscode.ExtensionContext, webview: vscode.Webview,
  name: string, scriptSources: string, values: Record<string, string> = {},
) {
  const root = webviewRoot(context);
  const csp = [
    "default-src 'none'",
    `script-src ${scriptSources}`,
    `style-src ${webview.cspSource} 'unsafe-inline'`,
    'img-src data: blob:',
    'font-src data:',
    "connect-src 'none'",
  ].join('; ');
  const all = { csp, baseUrl: webview.asWebviewUri(root).toString(), language: resolveLanguage(vscode.env.language), ...values };
  return templates.get(name)
    .replace(/\{\{([\w.]+)\}\}/g, (_, key) =>
      all[key] ?? escapeAttribute(translate(`page.${key}` as MessageKey)));
}

// The diagram page. An empty `initialCode` keeps its starter diagram.
export function buildEditorHtml(
  context: vscode.ExtensionContext, webview: vscode.Webview, initialCode: string, loadingLabel: string,
) {
  // The bundled Mermaid build uses Function() in places, so 'unsafe-eval' is required.
  return buildHtml(context, webview, 'editor.html', `${webview.cspSource} 'unsafe-eval'`,
    { initialCode: escapeAttribute(initialCode), loadingLabel: escapeAttribute(loadingLabel) });
}

// The side bar section, whose fields are those of the diagram page's edit window.
export function buildSideBarHtml(context: vscode.ExtensionContext, webview: vscode.Webview) {
  return buildHtml(context, webview, 'sidebar.html', webview.cspSource);
}
