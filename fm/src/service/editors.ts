// panel -> { id, panel, document, pageCode, pending, queue, history, item }
export const editors = new Map();

export function hasDiagram(document) {
  return Array.from(editors.values()).some((e) => e.document === document);
}
