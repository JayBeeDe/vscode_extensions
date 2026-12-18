/* global window, document */
import { h } from './component/element';
import DataProxy from './core/data_proxy';
import Sheet from './component/sheet';
import Bottombar from './component/bottombar';
import { cssPrefix } from './config';
import { locale, t } from './locale/locale';
import './index.less';
import '@vscode/codicons/dist/codicon.css';
import {
    findAllInSheets,
    findFirstMatch,
    findNextMatch,
    replaceAllInSheets,
    replaceCellText,
    type FindMatch,
    type FindOptions,
} from '../excel_find';
import { parseSpreadsheetLink } from '../excel_hyperlink';
import { expr2xy } from './core/alphabet';
import { getFontSizePxByPt } from './core/font';

export interface ExtendToolbarOption {
    tip?: string;
    el?: HTMLElement;
    icon?: string;
    onClick?: (data: object, sheet: object) => void;
}

export interface Options {
    mode?: 'edit' | 'read';
    showToolbar?: boolean;
    showGrid?: boolean;
    showContextmenu?: boolean;
    showBottomBar?: boolean;
    showEditInVSCode?: boolean;
    extendToolbar?: {
        left?: ExtendToolbarOption[];
        right?: ExtendToolbarOption[];
    };
    autoFocus?: boolean;
    view?: {
        height: () => number;
        width?: () => number;
    };
    row?: {
        len: number;
        height: number;
    };
    col?: {
        len: number;
        width?: number;
        indexWidth?: number;
        minWidth?: number;
    };
    style?: {
        bgcolor: string;
        align: 'left' | 'center' | 'right';
        valign: 'top' | 'middle' | 'bottom';
        textwrap: boolean;
        strike: boolean;
        underline: boolean;
        color: string;
        font: {
            name: 'Helvetica';
            size: number;
            bold: boolean;
            italic: false;
        };
    };
}

export type CELL_SELECTED = 'cell-selected';
export type CELLS_SELECTED = 'cells-selected';
export type CELL_EDITED = 'cell-edited';

export type CellMerge = [number, number];

export interface SpreadsheetEventHandler {
    (envt: CELL_SELECTED, callback: (cell: Cell, rowIndex: number, colIndex: number) => void): void;
    (envt: CELLS_SELECTED, callback: (cell: Cell, parameters: { sri: number; sci: number; eri: number; eci: number }) => void): void;
    (evnt: CELL_EDITED, callback: (text: string, rowIndex: number, colIndex: number) => void): void;
}

export interface ColProperties {
    width?: number;
}

export interface CellData {
    text: string;
    style?: number;
    merge?: CellMerge;
    /** false means not editable (matches an Excel locked cell) */
    editable?: boolean;
    /** formula result saved in the file, shown when the viewer can't compute the formula */
    cached?: string;
}

export interface RowData {
    cells: {
        [key: number]: CellData;
    };
    height?: number;
}

export interface RowsData {
    len?: number;
    [key: number]: RowData | number | undefined;
}

export interface SheetAutofilterData {
    ref: string;
    filters?: { ci: number; operator: string; value: unknown }[];
    sort?: { ci: number; order: string };
}

export interface SheetHyperlinkData {
    link: string;
    tooltip?: string;
}

export interface SheetValidationData {
    refs: string[];
    mode: string;
    type: string;
    required?: boolean;
    operator?: string;
    value?: string | string[] | number;
    /** original definition from the file (JSON) */
    source?: string;
}

export interface SheetImageAnchor {
    col: number;
    row: number;
    width?: number;
    height?: number;
    brCol?: number;
    brRow?: number;
    editAs?: string;
}

export interface SheetImage {
    id: string;
    imageId: number;
    extension: 'jpeg' | 'png' | 'gif' | 'bmp' | 'tiff' | 'svg' | 'emf' | 'wmf';
    base64: string;
    anchor: SheetImageAnchor;
}

export interface SheetBackgroundImage {
    imageId: number;
    extension: 'jpeg' | 'png' | 'gif' | 'bmp' | 'tiff' | 'svg' | 'emf' | 'wmf';
    base64: string;
}

/** Sheet name valid in xlsx: no []:*?/\, no leading or trailing ', at most 31 characters. */
export function sanitizeSheetName(name: string): string {
    let clean = name.replace(/[[\]:*?/\\]/g, '_').replace(/^'+|'+$/g, '').trim().slice(0, 31);
    if (clean.toLowerCase() === 'history') clean = `${clean}_`;
    return clean || t('bottombar.defaultSheetBase');
}

export interface SheetData {
    name?: string;
    freeze?: string;
    autofilter?: SheetAutofilterData;
    hyperlinks?: Record<string, SheetHyperlinkData>;
    validations?: SheetValidationData[];
    /** Excel worksheet protection settings (without the password) */
    sheetProtection?: Record<string, unknown>;
    /** codeName linking to the VBA worksheet module in macro workbooks (xlsm/xltm) */
    codeName?: string;
    /** id of the worksheet this sheet was loaded from, so a save updates that worksheet in place */
    sourceSheetId?: number;
    /** validations the viewer doesn't support (text length, time, custom...), written back as they were */
    extraValidations?: { ref: string; source: string }[];
    images?: SheetImage[];
    backgroundImage?: SheetBackgroundImage;
    styles?: CellStyle[];
    merges?: string[];
    cols?: {
        len?: number;
        [key: number]: ColProperties | number | undefined;
    };
    rows?: RowsData;
}

export interface SpreadsheetData {
    name?: string;
    [index: number]: SheetData;
}

export interface CellStyle {
    /** number format of the file, kept so that a save writes it back unchanged */
    numFmt?: string;
    /** font, fill and alignment of the file (JSON), written back under the viewer's changes */
    source?: string;
    align?: 'left' | 'center' | 'right';
    valign?: 'top' | 'middle' | 'bottom';
    font?: {
        name?: string;
        size?: number;
        bold?: boolean;
        italic?: boolean;
    };
    bgcolor?: string;
    textwrap?: boolean;
    strike?: boolean;
    underline?: boolean;
    color?: string;
    border?: {
        top?: string[];
        right?: string[];
        bottom?: string[];
        left?: string[];
    };
    format?: string;
}

export interface Editor { }
export interface Element { }
export interface Row { }
export interface Table { }
export interface Cell { }
export interface Sheet { }

export class Spreadsheet {
    private options: Options;
    private sheetIndex: number;
    private dataProxies: DataProxy[];
    private bottombar: Bottombar | null;
    private data: DataProxy;
    private sheet: Sheet;
    private sheetChangeListeners: ((index: number) => void)[] = [];
    private sheetListListeners: (() => void)[] = [];

    constructor(selectors: string | HTMLElement, options: Options = {}) {
        let targetEl = selectors;
        this.options = { showBottomBar: true, ...options };
        this.sheetIndex = 1;
        this.dataProxies = [];
        this.sheetChangeListeners = [];

        if (typeof selectors === 'string') {
            targetEl = document.querySelector(selectors) as HTMLElement;
        }

        this.bottombar = this.options.showBottomBar ? new Bottombar(
            () => {
                if (this.options.mode === 'read') return;
                const d = this.addSheet();
                this.sheet.resetData(d);
            },
            (index: number) => {
                const d = this.dataProxies[index];
                this.sheet.resetData(d);
                this.data = d;
                for (const listener of this.sheetChangeListeners) {
                    listener(index);
                }
            },
            (key: string) => {
                this.handleSheetMenu(key);
            },
            (index: number, value: string) => {
                // names that the file format accepts, and unique (without case)
                const name = this.uniqueSheetName(sanitizeSheetName(value), index);
                if (name !== value) this.bottombar?.setItemName(index, name);
                if (this.dataProxies[index].name === name) return;
                this.dataProxies[index].name = name;
                this.notifySheetList();
                this.sheet.trigger('change');
            },
            (from: number, to: number) => {
                this.moveSheetTo(from, to);
            }
        ) : null;

        this.data = this.addSheet();
        const rootEl = h('div', `${cssPrefix}`)
            .on('contextmenu', (evt: Event) => evt.preventDefault());

        (targetEl as HTMLElement).appendChild(rootEl.el);
        this.sheet = new Sheet(rootEl, this.data);

        if (this.bottombar !== null) {
            rootEl.child(this.bottombar.el);
        }
    }

    /** Formulas such as Sheet2!A1 read the other sheets of the workbook. */
    private bindSheetLookup(d: DataProxy) {
        (d as any).getSheetByName = (name: string) => this.dataProxies.find(it => it.name.toLowerCase() === name.toLowerCase());
        (d as any).getAllSheets = () => this.dataProxies;
    }

    addSheet(name?: string, active = true): DataProxy {
        const n = name || this.uniqueSheetName(t('bottombar.defaultSheetName', { number: this.dataProxies.length + 1 }));
        const d = new DataProxy(n, this.options);
        d.change = (...args: any[]) => {
            this.sheet.trigger('change', ...args);
        };
        this.bindSheetLookup(d);
        this.dataProxies.push(d);

        if (this.bottombar !== null) {
            this.bottombar.addItem(n, active, this.options);
        }
        this.sheetIndex += 1;
        this.notifySheetList();
        return d;
    }

    deleteSheet(): void {
        if (this.bottombar === null) return;

        const [oldIndex, nindex] = this.bottombar.deleteItem();
        if (oldIndex >= 0) {
            this.dataProxies.splice(oldIndex, 1);
            this.notifySheetList();
            if (nindex >= 0) {
                this.data = this.dataProxies[nindex];
                this.sheet.resetData(this.dataProxies[nindex]);
                for (const listener of this.sheetChangeListeners) {
                    listener(nindex);
                }
            }
            this.sheet.trigger('change');
        }
    }

    /** A name no other sheet uses, compared without case like Excel; exceptIndex is the renamed sheet. */
    private uniqueSheetName(base: string, exceptIndex = -1): string {
        const names = new Set(this.dataProxies.filter((_, i) => i !== exceptIndex).map(d => d.name.toLowerCase()));
        const trimmed = base.trim() || t('bottombar.defaultSheetBase');
        if (!names.has(trimmed.toLowerCase())) return trimmed;
        let i = 2;
        const suffixed = (n: number) => `${trimmed.slice(0, 31 - ` (${n})`.length)} (${n})`;
        while (names.has(suffixed(i).toLowerCase())) {
            i += 1;
        }
        return suffixed(i);
    }

    handleSheetMenu(key: string): void {
        if (this.options.mode === 'read' || this.bottombar === null) return;
        const index = this.bottombar.getContextSheetIndex();
        if (index < 0) return;
        if (key === 'delete') {
            this.deleteSheet();
        } else if (key === 'rename') {
            this.bottombar.startRename(index);
        } else if (key === 'duplicate') {
            this.duplicateSheet(index);
        }
    }

    moveSheetTo(from: number, to: number): void {
        if (this.bottombar === null) return;
        if (from === to || from < 0 || to < 0 || from >= this.dataProxies.length || to >= this.dataProxies.length) return;
        const [sheet] = this.dataProxies.splice(from, 1);
        this.dataProxies.splice(to, 0, sheet);
        this.bottombar.moveItem(from, to);
        this.notifySheetList();
        const active = this.getActiveSheetIndex();
        if (active === from || active === to) {
            for (const listener of this.sheetChangeListeners) {
                listener(this.getActiveSheetIndex());
            }
        }
        this.sheet.trigger('change');
    }

    duplicateSheet(sourceIndex: number): void {
        if (this.bottombar === null) return;
        const source = this.dataProxies[sourceIndex];
        if (!source) return;

        const copyName = this.uniqueSheetName(source.name);
        const sheetData = JSON.parse(JSON.stringify(source.getData())) as SheetData;
        sheetData.name = copyName;
        // The copy has no matching VBA worksheet module
        delete sheetData.codeName;
        delete sheetData.sourceSheetId;

        const nd = new DataProxy(copyName, this.options);
        this.bindSheetLookup(nd);
        nd.change = (...args: any[]) => {
            this.sheet.trigger('change', ...args);
        };
        nd.setData(sheetData);

        const insertAt = sourceIndex + 1;
        this.dataProxies.splice(insertAt, 0, nd);
        this.bottombar.insertItem(insertAt, copyName, true, this.options);
        this.notifySheetList();

        this.data = nd;
        this.sheet.resetData(nd);
        for (const listener of this.sheetChangeListeners) {
            listener(insertAt);
        }
        this.sheet.trigger('change');
    }

    loadData(data: SpreadsheetData | SpreadsheetData[]): this {
        const ds = Array.isArray(data) ? data : [data];
        if (this.bottombar !== null) {
            this.bottombar.clear();
        }
        this.dataProxies = [];
        if (ds.length > 0) {
            for (let i = 0; i < ds.length; i += 1) {
                const it = ds[i];
                const nd = this.addSheet(it.name, i === 0);
                nd.setData(it);
                if (i === 0) {
                    this.data = nd;
                    this.sheet.resetData(nd);
                }
            }
        }
        return this;
    }

    getData(): SpreadsheetData[] {
        return this.dataProxies.map(it => it.getData());
    }

    cellText(ri: number, ci: number, text: string, sheetIndex = 0): this {
        this.dataProxies[sheetIndex].setCellText(ri, ci, text, 'finished');
        return this;
    }

    cell(ri: number, ci: number, sheetIndex = 0): Cell {
        return this.dataProxies[sheetIndex].getCell(ri, ci);
    }

    cellStyle(ri: number, ci: number, sheetIndex = 0): CellStyle {
        return this.dataProxies[sheetIndex].getCellStyle(ri, ci);
    }

    reRender(): this {
        this.sheet.table.render();
        const sheet = this.sheet as any;
        if (sheet.editor?.cell) {
            sheet.editor.applyCellStyle(sheet.data.getSelectedCellStyle());
        }
        return this;
    }

    setSaveEnabled(enabled: boolean): this {
        (this.sheet as any).toolbar.setSaveEnabled(enabled);
        return this;
    }

    getActiveSheetIndex(): number {
        if (this.bottombar === null) return 0;
        const bar = this.bottombar as any;
        const idx = bar.items.findIndex((it: any) => it === bar.activeEl);
        return idx >= 0 ? idx : 0;
    }

    activateSheet(index: number): this {
        if (index < 0 || index >= this.dataProxies.length) return this;
        if (this.getActiveSheetIndex() === index) return this;
        if (this.bottombar !== null) {
            const bar = this.bottombar as any;
            const item = bar.items[index];
            if (item) bar.clickSwap2(item);
        } else {
            this.data = this.dataProxies[index];
            this.sheet.resetData(this.data);
        }
        return this;
    }

    scrollToCell(ri: number, ci: number, sheetIndex = 0): this {
        this.activateSheet(sheetIndex);
        const data = this.dataProxies[sheetIndex];
        if (!data) {
            return this;
        }
        const maxRi = Math.max(0, (data.rows.len ?? 1) - 1);
        const maxCi = Math.max(0, (data.cols.len ?? 1) - 1);
        const row = Math.min(Math.max(0, ri), maxRi);
        const col = Math.min(Math.max(0, ci), maxCi);
        (this.sheet as any).scrollToCell(row, col);
        return this;
    }

    getSelection(): { ri: number; ci: number; sheetIndex: number } {
        const { ri = 0, ci = 0 } = this.data.selector ?? {};
        return { ri, ci, sheetIndex: this.getActiveSheetIndex() };
    }

    autoFitColumns(sheetIndex = this.getActiveSheetIndex()): this {
        const data = this.dataProxies[sheetIndex];
        if (!data || typeof document === 'undefined') return this;

        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context) return this;

        const defaultStyle = data.defaultStyle();
        const rowLen = data.rows?.len ?? 0;
        const colLen = data.cols?.len ?? 0;
        const minWidth = data.cols?.minWidth ?? 60;
        const maxWidth = 720;
        const textPadding = 22;

        data.changeData(() => {
            for (let ci = 0; ci < colLen; ci += 1) {
                let width = minWidth;

                for (let ri = 0; ri < rowLen; ri += 1) {
                    const cell = data.getCell(ri, ci);
                    if (!cell || !cell.text || cell.merge) continue;

                    const style = data.getCellStyleOrDefault(ri, ci) ?? defaultStyle;
                    const fontName = style.font?.name || defaultStyle.font.name || 'Arial';
                    const fontSize = getFontSizePxByPt(style.font?.size || defaultStyle.font.size || 11);
                    const fontWeight = style.font?.bold ? '700' : '400';
                    const fontStyle = style.font?.italic ? 'italic' : 'normal';
                    context.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontName}`;

                    const lines = String(cell.text).split(/\r\n|\r|\n/);
                    for (const line of lines) {
                        const measured = Math.ceil(context.measureText(line).width) + textPadding;
                        if (measured > width) {
                            width = measured;
                        }
                    }
                }

                data.cols.setWidth(ci, Math.max(minWidth, Math.min(maxWidth, width)));
            }
        });

        if (sheetIndex === this.getActiveSheetIndex()) {
            this.sheet.resetData(data);
        }

        return this;
    }

    onSheetChange(cb: (index: number) => void): this {
        this.sheetChangeListeners.push(cb);
        return this;
    }

    /** Called when a sheet is added, removed, renamed or moved (the active one may change too). */
    onSheetListChange(cb: () => void): this {
        this.sheetListListeners.push(cb);
        return this;
    }

    private notifySheetList(): void {
        for (const listener of this.sheetListListeners) {
            listener();
        }
    }

    getSheetNames(): string[] {
        return this.dataProxies.map(it => it.name);
    }

    onOpenLink(cb: (payload: { link: string; tooltip?: string }) => void): this {
        this.sheet.on('open-link', cb);
        return this;
    }

    onProtectedCellDblClick(cb: () => void): this {
        this.sheet.on('protected-cell-dblclick', cb);
        return this;
    }

    onValidationError(cb: (message: string) => void): this {
        this.sheet.on('validation-error', cb);
        return this;
    }

    /** A paste or an autofill the sheet refused, with the reason (merged cells in the way). */
    onNotice(cb: (message: string) => void): this {
        this.sheet.on('notice', cb);
        return this;
    }

    findFirst(text: string, options: FindOptions = {}): FindMatch | null {
        return findFirstMatch(this.getData(), text, options, this.getActiveSheetIndex());
    }

    findNext(text: string, from: FindMatch, options: FindOptions = {}, backward = false): FindMatch | null {
        return findNextMatch(this.getData(), text, from, options, this.getActiveSheetIndex(), backward);
    }

    findAll(text: string, options: FindOptions = {}): FindMatch[] {
        return findAllInSheets(this.getData(), text, options, this.getActiveSheetIndex());
    }

    gotoMatch(match: FindMatch): this {
        // matches are data rows; with an autofilter sort the view rows differ
        const data = this.dataProxies[match.sheetIndex];
        const ri = data ? (data as any).getViewRowIndex(match.ri) : match.ri;
        this.scrollToCell(ri, match.ci, match.sheetIndex);
        return this;
    }

    replaceAt(match: FindMatch, findText: string, replaceText: string, options: FindOptions = {}): boolean {
        const sheets = this.getData();
        const before = this.dataProxies[match.sheetIndex]?.getData();
        const changed = replaceCellText(sheets, match, findText, replaceText, options);
        if (changed) {
            const data = this.dataProxies[match.sheetIndex];
            if (data) {
                // its own undo step
                (data as any).history.add(before);
                data.setData(sheets[match.sheetIndex]);
                if (match.sheetIndex === this.getActiveSheetIndex()) {
                    this.sheet.resetData(data);
                }
                this.sheet.trigger('change');
            }
        }
        return changed;
    }

    replaceAll(findText: string, replaceText: string, options: FindOptions = {}): number {
        const sheets = this.getData();
        const before = this.getData();
        const count = replaceAllInSheets(sheets, findText, replaceText, options, this.getActiveSheetIndex());
        if (count > 0) {
            for (let i = 0; i < this.dataProxies.length; i += 1) {
                if (JSON.stringify((before[i] as SheetData).rows) !== JSON.stringify((sheets[i] as SheetData).rows)) {
                    // one undo step per changed sheet
                    (this.dataProxies[i] as any).history.add(before[i]);
                }
                this.dataProxies[i].setData(sheets[i]);
            }
            this.sheet.resetData(this.data);
            this.sheet.trigger('change');
        }
        return count;
    }

    followHyperlink(payload: { link: string }): this {
        const parsed = parseSpreadsheetLink(payload.link);
        if (parsed.type === 'external') {
            this.sheet.trigger('open-external-link', parsed.url);
            return this;
        }
        const sheetIndex = this.dataProxies.findIndex((d) => d.name === parsed.sheetName);
        if (sheetIndex < 0) return this;
        const [ci, ri] = expr2xy(parsed.ref);
        this.scrollToCell(ri, ci, sheetIndex);
        return this;
    }

    /** Detach from the page before this spreadsheet is replaced by another one. */
    destroy(): void {
        (this.sheet as any).destroy();
    }

    on(eventName: string, func: (...args: any[]) => void): this {
        this.sheet.on(eventName, func);
        return this;
    }

    validate(): boolean {
        const { validations } = this.data;
        return validations.errors.size <= 0;
    }

    change(cb: (json: SpreadsheetData) => void): this {
        this.sheet.on('change', cb);
        return this;
    }

    static locale(lang: string, message: object): void {
        locale(lang, message);
    }
}

const spreadsheet = (el: string | HTMLElement, options: Options = {}): Spreadsheet => new Spreadsheet(el, options);

if (window) {
    (window as any).x_spreadsheet = spreadsheet;
    (window as any).x_spreadsheet.locale = (lang: string, message: object) => locale(lang, message);
}

export default Spreadsheet;
export { spreadsheet };
export type { FindMatch, FindOptions } from '../excel_find'; 
