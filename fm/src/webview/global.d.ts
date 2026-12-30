// mermaid.min.js, loaded by editor.html before the page's own script.
declare const mermaid: typeof import('mermaid').default;

interface SVGElement {
  // TypeScript only takes text; the DOM turns numbers into text.
  setAttribute(name: string, value: string | number): void;
}

interface Window {
  __mvNodePlusBuildLogged?: boolean;
}
