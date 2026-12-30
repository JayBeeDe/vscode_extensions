interface VsCodeApi {
  postMessage(message: any): void;
}

declare const acquireVsCodeApi: undefined | (() => VsCodeApi);

// VS Code's side of the page, or null when the page is opened outside VS Code.
export const vscode = typeof acquireVsCodeApi === 'undefined' ? null : acquireVsCodeApi();
