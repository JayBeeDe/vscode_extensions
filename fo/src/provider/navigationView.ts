import * as vscode from 'vscode';
import { i18n } from '@/common/global';
import { Handler } from '@/common/handler';
import { OFFICE_VIEW_TYPES } from './officeViewTypes';

/**
 * The "Navigation" section of the Explorer side bar: the pages, sheets or slides of the file in the
 * active editor, one item each, the current one marked, as its viewer sends them (`navigation`, then
 * `navigationCurrent` when only the current one changes): pages for the PDF, Document, eBook and
 * Parquet viewers, sheets for the spreadsheet and xMind editors, slides for the presentation viewer.
 * A click on an item sends `navigationReveal` with its index back to the viewer, which goes to it.
 * Always shown: empty, with a message, for any other editor.
 */
export const NAVIGATION_VIEW = 'foss-office.navigation';
const REVEAL_COMMAND = 'foss-office.navigation.reveal';
const VIEW_TYPES = new Set<string>(Object.values(OFFICE_VIEW_TYPES));

/** What a viewer sends: `count` items, the one at `current` (from 0) shown */
export interface NavigationState {
    kind: 'page' | 'sheet' | 'slide';
    count: number;
    current: number;
    /** the sheets' names, for `sheet` */
    names?: string[];
    /** the Parquet viewer's pages: `pageSize` rows each, `total` rows in all */
    rows?: { pageSize: number; total: number };
}

interface NavigationItem extends vscode.TreeItem {
    index: number;
}

const CURRENT_ICON = new vscode.ThemeIcon('circle-filled', new vscode.ThemeColor('charts.blue'));
const OTHER_ICON = new vscode.ThemeIcon('blank');

/** The state's items, labelled as the viewer names its pages, sheets or slides */
function buildItems(handlerId: number, state: NavigationState): NavigationItem[] {
    const items: NavigationItem[] = [];
    for (let index = 0; index < state.count; index++) {
        const number = index + 1;
        let label: string;
        let description: string | undefined;
        if (state.kind === 'sheet') {
            label = state.names?.[index] || i18n('navigation.sheet', { number });
        } else if (state.kind === 'slide') {
            label = i18n('navigation.slide', { number });
        } else {
            label = i18n('navigation.page', { number });
            if (state.rows) {
                const from = index * state.rows.pageSize + 1;
                const to = Math.min(state.rows.total, number * state.rows.pageSize);
                description = i18n('navigation.rows', { from, to });
            }
        }
        items.push({
            id: `${handlerId}#${state.kind}#${index}`,
            label,
            description,
            tooltip: description ? `${label}: ${description}` : label,
            iconPath: index === state.current ? CURRENT_ICON : OTHER_ICON,
            command: { command: REVEAL_COMMAND, title: '', arguments: [handlerId, index] },
            index,
        });
    }
    return items;
}

/** One panel showing a file, with what its viewer last sent */
interface Entry {
    id: number;
    handler: Handler;
    uri: string;
    items: NavigationItem[];
    current: number;
    /** when it last sent something: the latest one is shown when no panel of the file is in front */
    updated: number;
}

class NavigationProvider implements vscode.TreeDataProvider<NavigationItem> {
    private readonly changed = new vscode.EventEmitter<NavigationItem | NavigationItem[] | undefined>();
    readonly onDidChangeTreeData = this.changed.event;
    /** every panel of a foss-office viewer that can send its pages, sheets or slides, by id */
    readonly entries = new Map<number, Entry>();
    private shown: Entry | undefined;
    view: vscode.TreeView<NavigationItem> | undefined;

    set(entry: Entry, state: NavigationState | undefined) {
        entry.items = state ? buildItems(entry.id, state) : [];
        entry.current = state ? state.current : -1;
        entry.updated = Date.now();
        this.refresh();
    }

    setCurrent(entry: Entry, current: number) {
        const previous = entry.items[entry.current];
        const next = entry.items[current];
        entry.current = current;
        if (previous) previous.iconPath = OTHER_ICON;
        if (next) next.iconPath = CURRENT_ICON;
        if (entry !== this.shown) return;
        const changed = [previous, next].filter((item): item is NavigationItem => !!item);
        if (changed.length) this.changed.fire(changed);
        this.revealCurrent();
    }

    /** The panel of the active editor's file: the one in front when it is open in several */
    private activeEntry(): Entry | undefined {
        const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
        if (!(input instanceof vscode.TabInputCustom) || !VIEW_TYPES.has(input.viewType)) return undefined;
        const uri = input.uri.toString();
        const entries = [...this.entries.values()].filter(entry => entry.uri === uri);
        return entries.find(entry => entry.handler.panel.active)
            ?? entries.find(entry => entry.handler.panel.visible)
            ?? entries.sort((a, b) => b.updated - a.updated)[0];
    }

    /** Follows the active editor: the view shows the pages, sheets or slides of the file in it */
    refresh() {
        this.shown = this.activeEntry();
        if (this.view) {
            // nothing while the file loads
            this.view.message = this.shown ? undefined : i18n('navigation.none');
        }
        this.changed.fire(undefined);
        // once the tree has asked for the new items
        setTimeout(() => this.revealCurrent(), 50);
    }

    /** The current item selected and scrolled into view, while the section is open */
    private revealCurrent() {
        const item = this.shown?.items[this.shown.current];
        if (!item || !this.view?.visible) return;
        this.view.reveal(item, { select: true, focus: false }).then(undefined, () => undefined);
    }

    getTreeItem(item: NavigationItem) {
        return item;
    }

    getChildren(item?: NavigationItem): NavigationItem[] {
        if (item) return [];
        return this.shown?.items ?? [];
    }

    getParent() {
        return undefined;
    }
}

let provider: NavigationProvider | undefined;
let nextId = 1;

/** Registers the "Navigation" view; once, at activation */
export function registerNavigationView(context: vscode.ExtensionContext) {
    provider = new NavigationProvider();
    provider.view = vscode.window.createTreeView(NAVIGATION_VIEW, { treeDataProvider: provider });
    context.subscriptions.push(
        provider.view,
        vscode.commands.registerCommand(REVEAL_COMMAND, (id: number, index: number) => {
            provider?.entries.get(id)?.handler.emit('navigationReveal', index);
        }),
        provider.view.onDidChangeVisibility(() => provider?.refresh()),
        vscode.window.tabGroups.onDidChangeTabs(() => provider?.refresh()),
        vscode.window.tabGroups.onDidChangeTabGroups(() => provider?.refresh()),
    );
    provider.refresh();
}

/** Feeds the view with the pages, sheets or slides the viewer in this panel sends, until it closes */
export function bindNavigation(handler: Handler, uri: vscode.Uri) {
    if (!provider) return;
    const entry: Entry = { id: nextId++, handler, uri: uri.toString(), items: [], current: -1, updated: 0 };
    provider.entries.set(entry.id, entry);
    handler.on('navigation', (state?: NavigationState) => {
        const valid = state && Number.isInteger(state.count) && state.count > 0;
        provider?.set(entry, valid ? state : undefined);
    });
    handler.on('navigationCurrent', (current: number) => {
        if (Number.isInteger(current)) provider?.setCurrent(entry, current);
    });
    // the panel brought to the front, when the file is open in several
    handler.panel.onDidChangeViewState(() => provider?.refresh());
    // not handler.on('dispose'): it would replace commonHandler's listener
    handler.panel.onDidDispose(() => {
        provider?.entries.delete(entry.id);
        provider?.refresh();
    });
    provider.refresh();
}
