import * as vscode from 'vscode';
import { SimpleEventEmitter } from "./simpleEventEmitter";
import { WebviewPanel } from "vscode";
import { Output } from "./Output";

export class Handler {

    private isEnd: boolean;
    constructor(public panel: WebviewPanel, private eventEmitter: SimpleEventEmitter) { }

    get disposed(): boolean {
        return this.isEnd;
    }

    on(event: string, callback: (content: any) => any | Promise<any>): this {
        if (event != 'init') {
            const listens = this.eventEmitter.listeners(event)
            if (listens.length >= 1) {
                this.eventEmitter.removeListener(event, listens[0])
            }
        }
        this.eventEmitter.on(event, async (content: any) => {
            try {
                await callback(content)
            } catch (error) {
                Output.debug(error)
                vscode.window.showErrorMessage(error.message)
            }
        })
        return this;
    }

    emit(event: string, content?: any) {
        if (this.isEnd) return this;
        this.panel.webview.postMessage({ type: event, content })
        return this;
    }

    public static bind(panel: WebviewPanel, uri: vscode.Uri): Handler {
        const eventEmitter = new SimpleEventEmitter();

        const fileWatcher = Handler.createFileWatcher(uri);
        // a tool that writes a temporary file and renames it over this one, or a git checkout that
        // deletes and recreates it, shows as a creation
        const onFileEvent = (e: vscode.Uri) => {
            if (e.toString() === uri.toString()) {
                eventEmitter.emit("fileChange", e)
            }
        };
        fileWatcher?.onDidChange(onFileEvent)
        fileWatcher?.onDidCreate(onFileEvent)

        const changeDocumentSubscription = vscode.workspace.onDidChangeTextDocument(e => {
            if (e.document.uri.toString() === uri.toString() && e.contentChanges.length > 0) {
                eventEmitter.emit("externalUpdate", e)
            }
        });
        const handle = new Handler(panel, eventEmitter)
        panel.onDidDispose(() => {
            handle.isEnd = true;
            fileWatcher?.dispose()
            changeDocumentSubscription.dispose()
            eventEmitter.emit("dispose")
        });

        // bind from webview
        panel.webview.onDidReceiveMessage((message) => {
            eventEmitter.emit(message.type, message.content)
        })
        return handle;
    }

    private static createFileWatcher(uri: vscode.Uri): vscode.FileSystemWatcher | undefined {
        if (uri.scheme !== 'file' && !vscode.workspace.getWorkspaceFolder(uri)) {
            return undefined;
        }
        // watch the file's own folder, so files outside the workspace are covered too; the file
        // name is not used as a glob (it may contain [] or {}): events are filtered by uri instead
        const folder = vscode.Uri.joinPath(uri, '..');
        return vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, '*'), false, false, true);
    }

}
