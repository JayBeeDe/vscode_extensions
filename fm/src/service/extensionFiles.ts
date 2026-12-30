import * as vscode from 'vscode';

// A text file of the extension, which is on a web server in VS Code for the web.
export async function readExtensionFile(context: vscode.ExtensionContext, ...path: string[]) {
  const uri = vscode.Uri.joinPath(context.extensionUri, ...path);
  return new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
}
