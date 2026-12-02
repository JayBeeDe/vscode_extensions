import * as vscode from 'vscode';
import { i18n } from '@/common/global';
import { Handler } from '@/common/handler';
import { OFFICE_VIEW_TYPES } from './officeViewTypes';

/**
 * The "Schema" section of the Explorer side bar: the row count, author and columns of the
 * Parquet file in the active editor, as its viewer sends them (`parquetSchema`, Parquet.tsx).
 * Shown only while a Parquet viewer is the active editor.
 */
export const PARQUET_SCHEMA_VIEW = 'foss-office.parquetSchema';
const ACTIVE_CONTEXT = 'foss-office.parquetActive';

export interface ParquetSchema {
    rowCount: number;
    createdBy?: string;
    columns: { name: string, type: string }[];
}

type SchemaItem = vscode.TreeItem & { children?: SchemaItem[] };

/** The icon of a column, from its type, coloured as the editor's symbols are */
function columnIcon(type: string): vscode.ThemeIcon {
    const upper = type.toUpperCase();
    if (upper.includes('BOOL')) return new vscode.ThemeIcon('symbol-boolean', new vscode.ThemeColor('symbolIcon.booleanForeground'));
    if (['INT', 'FLOAT', 'DOUBLE', 'DECIMAL', 'NUM'].some(t => upper.includes(t))) {
        return new vscode.ThemeIcon('symbol-numeric', new vscode.ThemeColor('symbolIcon.numberForeground'));
    }
    if (['STRING', 'BYTE', 'UTF8'].some(t => upper.includes(t))) {
        return new vscode.ThemeIcon('symbol-string', new vscode.ThemeColor('symbolIcon.stringForeground'));
    }
    if (upper.includes('TIME') || upper.includes('DATE')) {
        return new vscode.ThemeIcon('symbol-event', new vscode.ThemeColor('symbolIcon.eventForeground'));
    }
    if (['JSON', 'STRUCT', 'MAP', 'LIST'].some(t => upper.includes(t))) {
        return new vscode.ThemeIcon('symbol-structure', new vscode.ThemeColor('symbolIcon.structForeground'));
    }
    return new vscode.ThemeIcon('symbol-field', new vscode.ThemeColor('symbolIcon.fieldForeground'));
}

class ParquetSchemaProvider implements vscode.TreeDataProvider<SchemaItem> {
    private readonly changed = new vscode.EventEmitter<void>();
    readonly onDidChangeTreeData = this.changed.event;
    /** each open Parquet file's schema, by uri */
    private readonly schemas = new Map<string, ParquetSchema>();
    private active: string | undefined;

    set(uri: vscode.Uri, schema: ParquetSchema | undefined) {
        if (schema) {
            this.schemas.set(uri.toString(), schema);
        } else {
            this.schemas.delete(uri.toString());
        }
        this.refresh();
    }

    /** Follows the active editor: the view shows the schema of the Parquet file in it */
    refresh() {
        const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
        const uri = input instanceof vscode.TabInputCustom && input.viewType === OFFICE_VIEW_TYPES.parquet
            ? input.uri.toString() : undefined;
        void vscode.commands.executeCommand('setContext', ACTIVE_CONTEXT, uri !== undefined);
        this.active = uri;
        this.changed.fire();
    }

    getTreeItem(item: SchemaItem) {
        return item;
    }

    getChildren(item?: SchemaItem): SchemaItem[] {
        if (item) return item.children ?? [];
        const schema = this.active && this.schemas.get(this.active);
        if (!schema) return [];
        const stat = (label: string, value: string, icon: string, color: string): SchemaItem => ({
            label,
            description: value,
            tooltip: `${label}: ${value}`,
            iconPath: new vscode.ThemeIcon(icon, new vscode.ThemeColor(color)),
        });
        const items = [stat(i18n('parquet.rows'), schema.rowCount.toLocaleString(), 'list-flat', 'charts.blue')];
        if (schema.createdBy) {
            items.push(stat(i18n('parquet.createdBy'), schema.createdBy, 'account', 'charts.purple'));
        }
        items.push({
            label: i18n('parquet.columns'),
            description: `${schema.columns.length}`,
            iconPath: new vscode.ThemeIcon('symbol-field', new vscode.ThemeColor('charts.yellow')),
            collapsibleState: vscode.TreeItemCollapsibleState.Expanded,
            children: schema.columns.map(column => ({
                label: column.name,
                description: column.type,
                tooltip: `${column.name}: ${column.type}`,
                iconPath: columnIcon(column.type),
            })),
        });
        return items;
    }
}

let provider: ParquetSchemaProvider | undefined;

/** Registers the "Schema" view; once, at activation */
export function registerParquetSchemaView(context: vscode.ExtensionContext) {
    provider = new ParquetSchemaProvider();
    context.subscriptions.push(
        vscode.window.registerTreeDataProvider(PARQUET_SCHEMA_VIEW, provider),
        vscode.window.tabGroups.onDidChangeTabs(() => provider?.refresh()),
        vscode.window.tabGroups.onDidChangeTabGroups(() => provider?.refresh()),
    );
    provider.refresh();
}

/** Feeds the view with what the Parquet viewer of `uri` sends, until its tab closes */
export function bindParquetSchema(handler: Handler, uri: vscode.Uri) {
    handler.on('parquetSchema', (schema?: ParquetSchema) => provider?.set(uri, schema));
    // not handler.on('dispose'): it would replace commonHandler's listener
    handler.panel.onDidDispose(() => provider?.set(uri, undefined));
}
