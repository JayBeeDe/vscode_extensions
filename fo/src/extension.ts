import * as vscode from 'vscode';
import { Global } from './common/global';
import { MarkdownEditorProvider } from './provider/markdownEditorProvider';
import { OfficeViewerProvider } from './provider/officeViewerProvider';
import { MarkdownService } from './service/markdownService';
import { bindMarkdownSearchReveal } from './service/markdown/searchReveal';
import { registerFolderView } from './service/markdown/folderView';
import { registerParquetSchemaView } from './provider/parquetSchemaView';
import { registerOutlineView } from './provider/outlineView';
import { registerNavigationView } from './provider/navigationView';
import { switchCsvEditor } from './service/csvService';
import { FileUtil } from './common/fileUtil';
import { ReactApp } from './common/reactApp';

export async function activate(context: vscode.ExtensionContext) {
	await Global.init(context);
	const viewOption = { webviewOptions: { retainContextWhenHidden: true } };
	bindMarkdownSearchReveal(context);
	registerFolderView(context);
	registerOutlineView(context);
	registerNavigationView(context);
	registerParquetSchemaView(context);
	FileUtil.init(context)
	ReactApp.init(context)
	const markdownService = new MarkdownService(context);
	const viewerInstance = new OfficeViewerProvider(context);
	const markdownEditorProvider = new MarkdownEditorProvider(context)
	context.subscriptions.push(
		vscode.commands.registerCommand('office.markdown.switch', (uri) => { markdownService.switchEditor(uri) }),
		vscode.commands.registerCommand('office.csv.switch', (uri) => { switchCsvEditor(uri) }),
		vscode.commands.registerCommand('office.markdown.paste', () => { markdownService.loadClipboardImage() }),
		vscode.window.registerCustomEditorProvider("foss-office.markdownViewer", markdownEditorProvider, viewOption),
		...viewerInstance.bindCustomEditors(viewOption)
	);
}

export function deactivate() { }
