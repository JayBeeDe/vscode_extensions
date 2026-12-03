import { App, Input, type InputRef, Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '@vscode/codicons/dist/codicon.css';
import { $t } from '../../i18n/i18nConfig.ts';
import { beginDocumentSaving, cancelDocumentSaving, handler, onSaveRequest, useDocumentLoading } from '../../util/vscode.ts';
import { useTheme } from '../../util/theme.ts';
import { withShortcut } from '../../util/shortcut.ts';
import { loadOfficeBuffer } from '../../util/loadOfficeContent.ts';
import {
    formatCellValue,
    getPageSize,
    isColumnEditable,
    openParquetFile,
    parseCellInput,
    readAllParquetRows,
    writeParquetBuffer,
    type ParquetColumnInfo,
    type ParquetFileInfo,
} from './parquetParser.ts';
import './Parquet.less';

const PAGE_SIZE = getPageSize();

type TableRow = Record<string, unknown> & { key: string };

function ParquetViewer() {
    const { message } = App.useApp();
    const [fileInfo, setFileInfo] = useState<ParquetFileInfo | null>(null);
    const [allRows, setAllRows] = useState<Record<string, unknown>[]>([]);
    const [page, setPage] = useState(0);
    // the page number being typed (null: the field shows the current page), applied on Enter or
    // when the field is left
    const [pageDraft, setPageDraft] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    useDocumentLoading(loading);
    const [error, setError] = useState<string | null>(null);
    const [editingRow, setEditingRow] = useState<number | null>(null);
    const [editingColumn, setEditingColumn] = useState<string | null>(null);
    const [editValue, setEditValue] = useState('');
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [readOnly, setReadOnly] = useState(false);
    // dark: the table takes VS Code's colours (dark-palette.css when VS Code is light)
    const vscodeTheme = useTheme() === 'dark';
    const readOnlyRef = useRef(false);
    // false while only the first page is read: an edit or a save then would lose the other rows
    const rowsCompleteRef = useRef(false);
    const fileInfoRef = useRef<ParquetFileInfo | null>(null);
    const allRowsRef = useRef<Record<string, unknown>[]>([]);
    const dirtyRef = useRef(false);
    const savingRef = useRef(false);
    const editInputRef = useRef<InputRef | null>(null);

    const totalPages = useMemo(() => {
        if (!fileInfo?.rowCount) return 1;
        return Math.max(1, Math.ceil(fileInfo.rowCount / PAGE_SIZE));
    }, [fileInfo?.rowCount]);

    const tableRows = useMemo<TableRow[]>(() => {
        const start = page * PAGE_SIZE;
        return allRows.slice(start, start + PAGE_SIZE).map((row, index) => ({
            ...row,
            key: `${page}-${index}`,
        }));
    }, [allRows, page]);

    const cancelEdit = useCallback(() => {
        setEditingRow(null);
        setEditingColumn(null);
        setEditValue('');
    }, []);

    const goToPage = useCallback((text: string) => {
        setPageDraft(null);
        const wanted = Number.parseInt(text, 10);
        if (Number.isNaN(wanted)) return;
        const next = Math.min(totalPages, Math.max(1, wanted)) - 1;
        if (next !== page) {
            cancelEdit();
            setPage(next);
        }
    }, [cancelEdit, page, totalPages]);

    const markDirty = useCallback(() => {
        if (dirtyRef.current) return;
        dirtyRef.current = true;
        setDirty(true);
        handler.emit('change');
    }, []);

    const handleSave = useCallback((backup = false) => {
        const info = fileInfoRef.current;
        if (!info || !rowsCompleteRef.current) return;
        if (backup) {
            handler.emit('save', [...new Uint8Array(writeParquetBuffer(info, allRowsRef.current))]);
            return;
        }
        if (!dirtyRef.current || savingRef.current || readOnlyRef.current) return;
        savingRef.current = true;
        setSaving(true);
        try {
            beginDocumentSaving();
            const buffer = writeParquetBuffer(info, allRowsRef.current);
            handler.emit('save', [...new Uint8Array(buffer)]);
        } catch (e) {
            cancelDocumentSaving();
            savingRef.current = false;
            setSaving(false);
            const errMessage = e instanceof Error ? e.message : $t('parquet.failedSave');
            setError(errMessage);
            message.error(errMessage);
        }
    }, [message]);

    const startEdit = useCallback((rowIndex: number, column: ParquetColumnInfo, value: unknown) => {
        if (readOnlyRef.current || !rowsCompleteRef.current || column.nested || !isColumnEditable(column.type)) return;
        setEditingRow(rowIndex);
        setEditingColumn(column.name);
        setEditValue(formatCellValue(value));
    }, []);

    useEffect(() => {
        if (editingRow == null || !editingColumn) return;
        editInputRef.current?.focus();
        editInputRef.current?.select();
    }, [editingColumn, editingRow]);

    const commitEdit = useCallback((rowIndex: number, column: ParquetColumnInfo) => {
        if (editingRow !== rowIndex || editingColumn !== column.name) return;
        const rows = [...allRowsRef.current];
        const row = rows[rowIndex];
        if (!row) {
            cancelEdit();
            return;
        }
        const parsed = parseCellInput(editValue, column);
        if (!parsed.ok) {
            // a value the column's type can't hold would fail the save
            message.error($t('parquet.invalidValue', { value: editValue.trim(), type: column.type }));
            return;
        }
        const nextValue = parsed.value;
        if (formatCellValue(row[column.name]) === formatCellValue(nextValue)) {
            cancelEdit();
            return;
        }
        row[column.name] = nextValue;
        allRowsRef.current = rows;
        setAllRows(rows);
        cancelEdit();
        markDirty();
    }, [cancelEdit, editValue, editingColumn, editingRow, markDirty, message]);

    const loadGenerationRef = useRef(0);

    const loadParquet = useCallback(async (payload: { path?: string; buffer?: number[]; readOnly?: boolean }) => {
        // `open` can arrive again while a load is running: only the latest one is applied
        const generation = ++loadGenerationRef.current;
        rowsCompleteRef.current = false;
        setLoading(true);
        setError(null);
        setFileInfo(null);
        fileInfoRef.current = null;
        setAllRows([]);
        allRowsRef.current = [];
        setPage(0);
        cancelEdit();
        dirtyRef.current = false;
        setDirty(false);
        savingRef.current = false;
        setSaving(false);
        const fileReadOnly = payload.readOnly === true;
        readOnlyRef.current = fileReadOnly;
        setReadOnly(fileReadOnly);
        try {
            const buffer = await loadOfficeBuffer(payload);
            const info = await openParquetFile(buffer);
            // the first page first, so a large file shows at once; then all rows
            if (info.rowCount > PAGE_SIZE) {
                const firstRows = await readAllParquetRows(info.file, info.metadata, PAGE_SIZE);
                if (generation !== loadGenerationRef.current) return;
                fileInfoRef.current = info;
                setFileInfo(info);
                allRowsRef.current = firstRows;
                setAllRows(firstRows);
                setLoading(false);
            }
            const rows = await readAllParquetRows(info.file, info.metadata);
            if (generation !== loadGenerationRef.current) return;
            rowsCompleteRef.current = true;
            const nextInfo = { ...info, rowCount: rows.length };
            fileInfoRef.current = nextInfo;
            setFileInfo(nextInfo);
            allRowsRef.current = rows;
            setAllRows(rows);
        } catch (e) {
            if (generation !== loadGenerationRef.current) return;
            setError(e instanceof Error ? e.message : $t('parquet.failedLoad'));
        } finally {
            if (generation === loadGenerationRef.current) {
                setLoading(false);
            }
        }
    }, [cancelEdit]);

    const tableColumns = useMemo<ColumnsType<TableRow>>(() => {
        if (!fileInfo) return [];
        const cols: ColumnsType<TableRow> = [
            {
                title: '#',
                key: '__index',
                width: 64,
                align: 'center',
                fixed: 'left',
                render: (_value, _row, index) => page * PAGE_SIZE + index + 1,
            },
        ];
        for (const column of fileInfo.columns) {
            cols.push({
                title: column.name,
                dataIndex: column.name,
                key: column.name,
                ellipsis: true,
                minWidth: 120,
                render: (value: unknown, _row, index) => {
                    const rowIndex = page * PAGE_SIZE + index;
                    const editing = editingRow === rowIndex && editingColumn === column.name;
                    if (editing) {
                        return (
                            <Input
                                ref={editInputRef}
                                size="small"
                                className="parquet-viewer__cell-input"
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                onBlur={() => commitEdit(rowIndex, column)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEdit(rowIndex, column);
                                    if (e.key === 'Escape') cancelEdit();
                                }}
                            />
                        );
                    }
                    return (
                        <span
                            className={`parquet-viewer__cell${!readOnly && !column.nested && isColumnEditable(column.type) ? ' parquet-viewer__cell--editable' : ''}`}
                            title={formatCellValue(value)}
                            onDoubleClick={() => startEdit(rowIndex, column, value)}
                        >
                            {formatCellValue(value)}
                        </span>
                    );
                },
            });
        }
        return cols;
    }, [cancelEdit, commitEdit, editValue, editingColumn, editingRow, fileInfo, page, readOnly, startEdit]);

    useEffect(() => {
        // the schema shows in the "Schema" section of VS Code's Explorer (parquetSchemaView.ts)
        handler.emit('parquetSchema', fileInfo ? {
            rowCount: fileInfo.rowCount,
            createdBy: fileInfo.createdBy,
            columns: fileInfo.columns.map(({ name, type }) => ({ name, type })),
        } : undefined);
    }, [fileInfo]);

    // the pages show in the "Navigation" section of VS Code's Explorer (navigationView.ts), the
    // current one marked; a click on one there goes to it
    const pageRef = useRef(page);
    const totalPagesRef = useRef(totalPages);
    useEffect(() => {
        pageRef.current = page;
        totalPagesRef.current = totalPages;
    }, [page, totalPages]);
    useEffect(() => {
        handler.emit('navigation', fileInfo ? {
            kind: 'page',
            count: totalPages,
            current: pageRef.current,
            rows: { pageSize: PAGE_SIZE, total: fileInfo.rowCount },
        } : undefined);
    }, [fileInfo, totalPages]);
    useEffect(() => {
        handler.emit('navigationCurrent', page);
    }, [page]);
    useEffect(() => {
        handler.on('navigationReveal', (index: number) => {
            const next = Math.min(totalPagesRef.current - 1, Math.max(0, Number(index)));
            if (Number.isNaN(next) || next === pageRef.current) return;
            cancelEdit();
            setPageDraft(null);
            setPage(next);
        });
    }, [cancelEdit]);

    useEffect(() => {
        // Ctrl+S goes through VS Code, which asks for the content
        onSaveRequest((backup) => handleSave(backup));
    }, [handleSave]);

    useEffect(() => {
        handler
            .on('open', (payload) => { void loadParquet(payload); })
            .on('saveDone', () => {
                savingRef.current = false;
                setSaving(false);
                dirtyRef.current = false;
                setDirty(false);
                message.success($t('parquet.saveSuccess'));
            })
            .on('saveFailed', (payload?: { message?: string }) => {
                savingRef.current = false;
                setSaving(false);
                if (payload?.message) {
                    message.error(payload.message);
                }
            })
            .emit('init');
    }, [loadParquet, message]);

    const tableHeight = 'calc(100vh - 87px)';

    return (
        <div className={`parquet-viewer${vscodeTheme ? '' : ' parquet-viewer--light'}`}>
            <div className="parquet-viewer__body">
                <main className="parquet-viewer__main">
                    {readOnly && !loading && !error && fileInfo && (
                        <div className="parquet-viewer__readonly-banner">
                            {$t('parquet.readOnly')}
                        </div>
                    )}
                    {error ? (
                        <div className="parquet-viewer__empty">
                            <div className="parquet-viewer__error">
                                <span className="codicon codicon-error" />
                                <span>{error}</span>
                            </div>
                        </div>
                    ) : fileInfo ? (
                        <>
                            <div className="parquet-viewer__toolbar">
                                <div className="parquet-viewer__toolbar-left">
                                    {dirty && <span className="parquet-viewer__dirty-dot" title={$t('parquet.unsaved')} />}
                                    <button
                                        type="button"
                                        className="parquet-viewer__save-btn"
                                        title={withShortcut($t('parquet.save'), 'Ctrl+S')}
                                        aria-label={$t('parquet.save')}
                                        disabled={!dirty || saving || readOnly}
                                        onClick={() => handleSave()}
                                    >
                                        <span className={`codicon ${saving ? 'codicon-loading codicon-modifier-spin' : 'codicon-save'}`} />
                                    </button>
                                    <div className="parquet-viewer__pager">
                                        <button
                                            type="button"
                                            className="parquet-viewer__pager-btn"
                                            disabled={page <= 0}
                                            onClick={() => { cancelEdit(); setPage((p) => Math.max(0, p - 1)); }}
                                            aria-label={$t('common.previousPage')}
                                        >
                                            <span className="codicon codicon-chevron-left" />
                                        </button>
                                        <span className="parquet-viewer__pager-info">
                                            <input
                                                type="number"
                                                className="parquet-viewer__page-input"
                                                min={1}
                                                max={totalPages}
                                                step={1}
                                                value={pageDraft ?? `${page + 1}`}
                                                aria-label={$t('parquet.pageNumber')}
                                                onChange={(e) => setPageDraft(e.target.value)}
                                                onBlur={(e) => goToPage(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') goToPage(e.currentTarget.value);
                                                    if (e.key === 'Escape') setPageDraft(null);
                                                }}
                                            />
                                            / {totalPages}
                                        </span>
                                        <button
                                            type="button"
                                            className="parquet-viewer__pager-btn"
                                            disabled={page >= totalPages - 1}
                                            onClick={() => { cancelEdit(); setPage((p) => Math.min(totalPages - 1, p + 1)); }}
                                            aria-label={$t('common.nextPage')}
                                        >
                                            <span className="codicon codicon-chevron-right" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                            <div className="parquet-viewer__table-wrap">
                                <Table<TableRow>
                                    className="parquet-table"
                                    dataSource={tableRows}
                                    columns={tableColumns}
                                    pagination={false}
                                    size="small"
                                    scroll={{ y: tableHeight, x: 'max-content' }}
                                />
                            </div>
                        </>
                    ) : null}
                </main>
            </div>
        </div>
    );
}

export default function Parquet() {
    return (
        <App className="parquet-app">
            <ParquetViewer />
        </App>
    );
}
