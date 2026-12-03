import * as vscode from 'vscode';
import { i18n } from '@/common/global';
import { Handler } from '@/common/handler';
import { OFFICE_VIEW_TYPES } from './officeViewTypes';

/**
 * The "File Outlines" section of the Explorer side bar: the headings of the file in the active editor,
 * as its viewer sends them (`outline`), for the Markdown editor, PDF, Document and eBook viewers.
 * A click on a heading sends `outlineReveal` with its id back to the viewer, which scrolls to it.
 * The heading the viewer is at (`outlineCurrent`, sent as it scrolls or turns pages) stays selected.
 * Always shown: empty, with a message, for any other editor.
 */
export const OUTLINE_VIEW = 'foss-office.outline';
const REVEAL_COMMAND = 'foss-office.outline.reveal';
const MARKDOWN_VIEW_TYPE = 'foss-office.markdownViewer';
const VIEW_TYPES = new Set<string>([...Object.values(OFFICE_VIEW_TYPES), MARKDOWN_VIEW_TYPE]);

/** A heading as a viewer sends it, in document order; `level` 1 is the top level */
export interface OutlineHeading {
    id: string;
    title: string;
    level: number;
}

interface OutlineItem extends vscode.TreeItem {
    children: OutlineItem[];
    level: number;
    parent?: OutlineItem;
}

/** A file's headings, as a tree, and by id */
interface Outline {
    roots: OutlineItem[];
    byId: Map<string, OutlineItem>;
}

/** The flat list of headings as a tree: each heading holds the following deeper ones */
function buildTree(uri: string, headings: OutlineHeading[]): Outline {
    const roots: OutlineItem[] = [];
    const byId = new Map<string, OutlineItem>();
    const stack: OutlineItem[] = [];
    for (const heading of headings) {
        const item: OutlineItem = {
            id: `${uri}#${heading.id}`,
            label: heading.title,
            tooltip: heading.title,
            command: { command: REVEAL_COMMAND, title: '', arguments: [uri, heading.id] },
            children: [],
            level: heading.level,
        };
        byId.set(heading.id, item);
        while (stack.length && stack[stack.length - 1].level >= heading.level) stack.pop();
        const parent = stack[stack.length - 1];
        if (parent) {
            item.parent = parent;
            parent.children.push(item);
            parent.collapsibleState = vscode.TreeItemCollapsibleState.Expanded;
        } else {
            roots.push(item);
        }
        stack.push(item);
    }
    return { roots, byId };
}

class OutlineProvider implements vscode.TreeDataProvider<OutlineItem> {
    private readonly changed = new vscode.EventEmitter<void>();
    readonly onDidChangeTreeData = this.changed.event;
    /** the panels showing each file, by uri: an outline is kept while one is open */
    readonly handlers = new Map<string, Set<Handler>>();
    /** each file's headings, by uri; undefined until its viewer has sent them */
    private readonly outlines = new Map<string, Outline>();
    /** the id of the heading each file's viewer is at, by uri */
    private readonly currents = new Map<string, string>();
    private active: string | undefined;
    view: vscode.TreeView<OutlineItem> | undefined;

    set(uri: string, headings: OutlineHeading[] | undefined) {
        if (headings) {
            this.outlines.set(uri, buildTree(uri, headings));
        } else {
            this.outlines.delete(uri);
            this.currents.delete(uri);
        }
        // also when the file is not the active one yet: its tab may not be reported active yet
        this.refresh();
    }

    setCurrent(uri: string, id: string | undefined) {
        if (id === undefined) this.currents.delete(uri);
        else this.currents.set(uri, id);
        if (uri === this.active) this.revealCurrent();
    }

    /** The current heading selected and scrolled into view (its parents expanded), while the section is open */
    private revealCurrent() {
        if (!this.active || !this.view?.visible) return;
        const id = this.currents.get(this.active);
        const item = id === undefined ? undefined : this.outlines.get(this.active)?.byId.get(id);
        if (!item) return;
        this.view.reveal(item, { select: true, focus: false, expand: false }).then(undefined, () => undefined);
    }

    /** Follows the active editor: the view shows the outline of the file in it */
    refresh() {
        const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
        this.active = input instanceof vscode.TabInputCustom && VIEW_TYPES.has(input.viewType)
            ? input.uri.toString() : undefined;
        if (this.view) {
            const supported = this.active !== undefined && this.handlers.has(this.active);
            const outline = this.active ? this.outlines.get(this.active) : undefined;
            // nothing while the file loads
            this.view.message = !supported ? i18n('outline.none')
                : outline?.roots.length === 0 ? i18n('outline.empty') : undefined;
        }
        this.changed.fire();
        // once the tree has asked for the new items
        setTimeout(() => this.revealCurrent(), 50);
    }

    getTreeItem(item: OutlineItem) {
        return item;
    }

    getChildren(item?: OutlineItem): OutlineItem[] {
        if (item) return item.children;
        return (this.active && this.outlines.get(this.active)?.roots) || [];
    }

    getParent(item: OutlineItem) {
        return item.parent;
    }
}

let provider: OutlineProvider | undefined;

/** Registers the "File Outlines" view; once, at activation */
export function registerOutlineView(context: vscode.ExtensionContext) {
    provider = new OutlineProvider();
    provider.view = vscode.window.createTreeView(OUTLINE_VIEW, { treeDataProvider: provider });
    context.subscriptions.push(
        provider.view,
        vscode.commands.registerCommand(REVEAL_COMMAND, (uri: string, id: string) => {
            const panels = [...provider?.handlers.get(uri) ?? []];
            // the panel in front, when the file is open in several
            const target = panels.find(h => h.panel.active) ?? panels.find(h => h.panel.visible) ?? panels[0];
            target?.emit('outlineReveal', id);
        }),
        provider.view.onDidChangeVisibility(() => provider?.refresh()),
        vscode.window.tabGroups.onDidChangeTabs(() => provider?.refresh()),
        vscode.window.tabGroups.onDidChangeTabGroups(() => provider?.refresh()),
    );
    provider.refresh();
}

/** Feeds the view with the headings the viewer of `uri` sends, until its last panel closes */
export function bindOutline(handler: Handler, uri: vscode.Uri) {
    const key = uri.toString();
    if (!provider) return;
    const handlers = provider.handlers.get(key) ?? new Set<Handler>();
    handlers.add(handler);
    provider.handlers.set(key, handlers);
    handler.on('outline', (headings?: OutlineHeading[]) => provider?.set(key, Array.isArray(headings) ? headings : []));
    handler.on('outlineCurrent', (id?: string) => provider?.setCurrent(key, typeof id === 'string' ? id : undefined));
    // not handler.on('dispose'): it would replace commonHandler's listener
    handler.panel.onDidDispose(() => {
        handlers.delete(handler);
        if (handlers.size === 0) {
            provider?.handlers.delete(key);
            provider?.set(key, undefined);
        }
        provider?.refresh();
    });
    provider.refresh();
}
