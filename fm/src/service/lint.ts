// Checks Mermaid code in the extension itself, for files open in the text
// editor without their diagram. It runs the same Mermaid build and the same error
// description as the diagram page, so both report the same problems.
import * as vscode from 'vscode';
import { describeSyntaxError } from '../common/syntaxErrors';
import { readExtensionFile } from './extensionFiles';

let mermaid: Promise<any> = null; // loaded at the first check

async function load(context: vscode.ExtensionContext) {
  const noop = () => {};
  // What Mermaid needs of a browser to parse. Without a createHTMLDocument its
  // HTML sanitizer returns text as is, which is fine: nothing is displayed.
  const window: any = {
    console: { log: noop, info: noop, debug: noop, warn: noop, error: noop, trace: noop },
    setTimeout, clearTimeout, queueMicrotask, structuredClone, performance,
    URL, TextEncoder, TextDecoder, btoa, atob,
    addEventListener: noop,
    removeEventListener: noop,
    Element: class {},
    document: {
      nodeType: 9,
      implementation: {},
      createElement: () => ({}),
      querySelectorAll: () => [],
      addEventListener: noop,
    },
  };
  window.window = window;
  window.self = window;
  window.globalThis = window;
  window.__esbuild_esm_mermaid_nm = {}; // a global variable of the build, read back from globalThis
  // A function whose parameters hide the real globals: it runs in VS Code for the web too, and
  // nothing of Mermaid is left in the extension host's own.
  const code = await readExtensionFile(context, 'out', 'webview', 'mermaid.min.js');
  new Function(...Object.keys(window), code)(...Object.values(window));
  window.mermaid.initialize({ startOnLoad: false, securityLevel: 'loose' });
  return window.mermaid;
}

// The problem in `code`, as { line, message, detail }, or null.
export async function lint(context: vscode.ExtensionContext, code: string) {
  mermaid ??= load(context);
  const { parse } = await mermaid;
  try {
    await parse(code);
    return null;
  } catch (err) {
    // Something of the browser is missing here: not an error in the code.
    if (err && (err.name === 'TypeError' || err.name === 'ReferenceError')) return null;
    return describeSyntaxError(err, code);
  }
}
