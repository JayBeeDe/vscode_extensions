// What the page asks of VS Code, provided by bridge.ts in the diagram page and by
// sidebar.ts in the side bar. Empty when the page is opened outside VS Code.
export interface Host {
  confirm?(message: string, detail: string, action: string): Promise<boolean>;
  history?(action: 'undo' | 'redo'): void;
  editPalette?(): void;
  toggleEditLocation?(): void;
  showItem?(item: any): void;
  focusItem?(): void;
}

export const host: Host = {};
