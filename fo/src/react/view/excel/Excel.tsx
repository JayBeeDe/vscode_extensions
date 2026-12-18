import { App, Button, Modal, Radio } from "antd";
import { useCallback, useEffect, useRef, useState } from "react";
import { beginDocumentSaving, cancelDocumentSaving, handler, onSaveRequest, useDocumentLoading } from "../../util/vscode.ts";
import { useTheme } from "../../util/theme.ts";
import { loadOfficeBuffer } from "../../util/loadOfficeContent.ts";
import './Excel.less';
import { MIN_VIEW_COLS, MIN_VIEW_ROWS } from "./excel_meta.ts";
import { detectCsvEncoding, type CsvEncoding } from "./csvEncoding.ts";
import type { CsvFormat } from "./csvFormat.ts";
import { loadSheets } from "./excel_reader.ts";
import { export_xlsx, exportSaveAs, buildFormattingSnapshot, hasFormattingChanged } from "./excel_writer.ts";
import Spreadsheet from './x-spreadsheet/index';
import FindReplacePanel, { type FindReplacePanelHandle } from './FindReplacePanel';
import { parseSpreadsheetLink } from './excel_hyperlink';
import { initExcelLocale, t } from './excel_i18n';
import { $t } from '../../i18n/i18nConfig.ts';

initExcelLocale();

// the spreadsheet remembers nothing between two openings: the selected cell and sheet, which older
// versions kept per file under `<documentCacheId>-excel-view`, are removed once
function purgeLegacyViewState() {
    try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (key?.endsWith('-excel-view')) localStorage.removeItem(key);
        }
    } catch {
        // storage unavailable: nothing to remove
    }
}
purgeLegacyViewState();

function isCsvLikeExt(ext: string): boolean {
    return /^(csv|tsv)$/i.test(ext.replace(/^\./, ''));
}

function ExcelViewer() {
    const { message, modal } = App.useApp();
    const [loading, setLoading] = useState(true)
    useDocumentLoading(loading)
    const theme = useTheme()
    const [readOnly, setReadOnly] = useState(false)
    const [findPanel, setFindPanel] = useState<'find' | 'replace' | null>(null)
    const findPanelRef = useRef<'find' | 'replace' | null>(null)
    const findReplacePanelRef = useRef<FindReplacePanelHandle>(null)
    const [loadError, setLoadError] = useState<string | null>(null)
    const [saveAsVisible, setSaveAsVisible] = useState(false)
    const [saveAsFormat, setSaveAsFormat] = useState('xlsx')
    const [activeSpreadsheet, setActiveSpreadsheet] = useState<Spreadsheet | null>(null)
    const extRef = useRef('')
    const sourceBufferRef = useRef<ArrayBuffer | null>(null)
    const readOnlyRef = useRef(false)
    const spreadSheetRef = useRef<Spreadsheet | null>(null)
    const csvEncodingRef = useRef<CsvEncoding>('utf8')
    const csvDelimiterRef = useRef(',')
    const csvFormatRef = useRef<CsvFormat | undefined>(undefined)
    const initialFormattingRef = useRef('')

    useEffect(() => {
        findPanelRef.current = findPanel;
    }, [findPanel]);

    // dark: the grid takes VS Code's colours (dark-palette.css when VS Code is light)
    const adaptiveColorMode = theme === 'dark';

    useEffect(() => {
        document.body.classList.toggle('office-adaptive', adaptiveColorMode)
        return () => {
            document.body.classList.remove('office-adaptive')
        }
    }, [adaptiveColorMode])

    useEffect(() => {
        // the canvas grid reads its colours when it draws
        requestAnimationFrame(() => spreadSheetRef.current?.reRender())
    }, [adaptiveColorMode])

    const handleAutoFitColumns = useCallback(() => {
        const spreadSheet = spreadSheetRef.current;
        if (!spreadSheet) return;
        spreadSheet.autoFitColumns();
        if (!readOnlyRef.current) {
            spreadSheet.setSaveEnabled(true);
            handler.emit('change');
        }
        message.success({ duration: 1.5, content: t('viewer.autoFitDone'), className: 'excel-save-success-message' });
    }, [message]);

    const handleSaveAs = useCallback(() => {
        setSaveAsVisible(true);
    }, []);

    // e.g. a sheet name that the file format rejects
    const reportSaveError = useCallback((error: unknown) => {
        const msg = error instanceof Error ? error.message : String(error);
        console.error(`Failed to save Excel file: ${msg}`);
        message.error({ duration: 5, content: msg });
    }, [message]);

    const handleSave = useCallback(async () => {
        const spreadSheet = spreadSheetRef.current;
        if (!spreadSheet) return;
        if (readOnlyRef.current) {
            await handleSaveAs();
            return;
        }

        const ext = extRef.current.replace(/^\./, '').toLowerCase();
        const sheets = spreadSheet.getData();
        const csvEncoding = csvEncodingRef.current;
        const csvDelimiter = csvDelimiterRef.current;

        // csv and tsv hold a single sheet
        const extraSheets = (ext === 'csv' || ext === 'tsv') && sheets.length > 1;
        if (ext !== 'xlsx' && ext !== 'xlsm' && ext !== 'xltx' && ext !== 'xltm' && (extraSheets || hasFormattingChanged(initialFormattingRef.current, sheets))) {
            await new Promise<void>((resolve) => {
                const dialog = modal.confirm({
                    title: t('viewer.formatCannotPreserveTitle'),
                    content: t(extraSheets ? 'viewer.onlyFirstSheetContent' : 'viewer.formatCannotPreserveContent', { format: ext.toUpperCase() }),
                    okText: t('viewer.saveAsXlsx'),
                    cancelText: t('button.cancel'),
                    centered: true,
                    getContainer: () => document.body,
                    onOk: async () => {
                        try {
                            await export_xlsx(spreadSheet, 'xlsx', csvEncoding, { saveAs: true }, csvDelimiter);
                        } catch (error) {
                            reportSaveError(error);
                            throw error;
                        }
                    },
                    onCancel: () => { },
                    footer: () => (
                        <>
                            <Button
                                style={{ padding: '3px 12px', height: 'auto' }}
                                onClick={() => dialog.destroy()}
                            >
                                {t('button.cancel')}
                            </Button>
                            <Button
                                style={{ padding: '3px 12px', height: 'auto' }}
                                onClick={() => {
                                    void (async () => {
                                        dialog.destroy();
                                        try {
                                            beginDocumentSaving();
                                            await export_xlsx(spreadSheet, extRef.current, csvEncoding, { vbaSource: sourceBufferRef.current ?? undefined, csvFormat: csvFormatRef.current }, csvDelimiter);
                                        } catch (error) {
                                            cancelDocumentSaving();
                                            reportSaveError(error);
                                        }
                                    })();
                                }}
                            >
                                {t('viewer.saveAsOriginal')}
                            </Button>
                            <Button
                                type="primary"
                                style={{ padding: '3px 12px', height: 'auto' }}
                                onClick={() => {
                                    void (async () => {
                                        try {
                                            dialog.destroy();
                                            await export_xlsx(spreadSheet, 'xlsx', csvEncoding, { saveAs: true }, csvDelimiter);
                                        } catch (error) {
                                            reportSaveError(error);
                                        }
                                    })();
                                }}
                            >
                                {t('viewer.saveAsXlsx')}
                            </Button>
                        </>
                    ),
                    afterClose: () => resolve(),
                });
            });
            return;
        }

        try {
            beginDocumentSaving();
            // the save button is disabled once the host confirms the write (saveDone)
            await export_xlsx(spreadSheet, extRef.current, csvEncoding, { vbaSource: sourceBufferRef.current ?? undefined, csvFormat: csvFormatRef.current }, csvDelimiter);
        } catch (error) {
            cancelDocumentSaving();
            reportSaveError(error);
        }
    }, [modal, handleSaveAs, reportSaveError]);

    const confirmSaveAs = useCallback(async (fmt: string) => {
        const spreadSheet = spreadSheetRef.current;
        if (!spreadSheet) return;
        setSaveAsVisible(false);
        try {
            // a copy is written elsewhere: this document keeps its unsaved changes
            await exportSaveAs(spreadSheet, fmt, csvEncodingRef.current, csvDelimiterRef.current);
        } catch (error) {
            reportSaveError(error);
        }
    }, [reportSaveError]);

    useEffect(() => {
        // Ctrl+S goes through VS Code, which asks for the content
        onSaveRequest(async (backup) => {
            const spreadSheet = spreadSheetRef.current;
            if (backup) {
                if (spreadSheet) {
                    await export_xlsx(spreadSheet, extRef.current, csvEncodingRef.current, { vbaSource: sourceBufferRef.current ?? undefined, csvFormat: csvFormatRef.current }, csvDelimiterRef.current);
                }
                return;
            }
            if (readOnlyRef.current) {
                await handleSaveAs();
            } else {
                await handleSave();
            }
        });
    }, [handleSave, handleSaveAs]);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.code === 'KeyF') {
                e.preventDefault();
                if (findPanelRef.current) {
                    if (findPanelRef.current !== 'find') {
                        setFindPanel('find');
                    }
                    findReplacePanelRef.current?.focusFindInput(true);
                } else {
                    setFindPanel('find');
                }
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.code === 'KeyH') {
                e.preventDefault();
                setFindPanel(readOnlyRef.current ? 'find' : 'replace');
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.altKey && e.code === 'Digit0') {
                e.preventDefault();
                handleAutoFitColumns();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [handleAutoFitColumns]);

    useEffect(() => {
        const container = document.getElementById('container');

        // `open` can arrive again while a load is running: only the latest one is applied
        let loadGeneration = 0;

        const initSpreadsheet = async (buffer: ArrayBuffer, payload: any, generation: number) => {
            const fileReadOnly = payload.readOnly === true;
            const { sheets, maxLength, maxCols, csvDelimiter, csvFormat } = await loadSheets(buffer, payload.ext);
            if (generation !== loadGeneration) {
                return;
            }
            if (payload.ext?.match(/csv|tsv/i)) {
                csvEncodingRef.current = detectCsvEncoding(buffer);
            }
            sourceBufferRef.current = buffer;
            if (csvDelimiter) {
                csvDelimiterRef.current = csvDelimiter;
            }
            csvFormatRef.current = csvFormat;
            const viewRowLen = Math.max(maxLength ?? 0, MIN_VIEW_ROWS);
            const viewColLen = Math.max(maxCols ?? 0, MIN_VIEW_COLS);
            // the previous instance must stop listening to the window (keys, paste...)
            spreadSheetRef.current?.destroy();
            container.innerHTML = '';
            const spreadSheet = new Spreadsheet(container, {
                mode: fileReadOnly ? 'read' : 'edit',
                showToolbar: true,
                extendToolbar: {
                    right: [
                        {
                            tip: `${t('viewer.autoFitColumns')} (${navigator.platform.includes('Mac') ? 'Cmd+Alt+0' : 'Ctrl+Alt+0'})`,
                            el: (() => {
                                const button = document.createElement('span');
                                button.textContent = 'AF';
                                button.className = 'excel-autofit-badge';
                                return button;
                            })(),
                            onClick: () => {
                                handleAutoFitColumns();
                            },
                        },
                    ],
                },
                showEditInVSCode: isCsvLikeExt(payload.ext ?? ''),
                row: { len: viewRowLen, height: 30 },
                col: { len: viewColLen },
                view: { height: () => window.innerHeight - 2 },
            });
            spreadSheetRef.current = spreadSheet;
            setActiveSpreadsheet(spreadSheet);
            setLoading(false);
            spreadSheet.loadData(sheets);
            if (!fileReadOnly) {
                spreadSheet.on('save', () => void handleSave());
            }
            spreadSheet.on('save-as', () => { void handleSaveAs(); });
            spreadSheet.on('edit-in-vscode', () => { handler.emit('editInVSCode', true); });
            spreadSheet.on('find', () => {
                if (findPanelRef.current) {
                    if (findPanelRef.current !== 'find') {
                        setFindPanel('find');
                    }
                    findReplacePanelRef.current?.focusFindInput(true);
                } else {
                    setFindPanel('find');
                }
            });
            spreadSheet.onOpenLink((linkPayload) => {
                const parsed = parseSpreadsheetLink(linkPayload.link);
                if (parsed.type === 'internal') {
                    spreadSheet.followHyperlink(linkPayload);
                } else {
                    handler.emit('openExternal', parsed.url);
                }
            });
            spreadSheet.onProtectedCellDblClick(() => {
                message.info({ duration: 2, content: t('viewer.protectedCell'), className: 'excel-protected-cell-message' });
            });
            spreadSheet.onValidationError((errMessage) => {
                message.warning({ duration: 2, content: errMessage, className: 'excel-validation-error-message' });
            });
            spreadSheet.on('change', () => {
                if (!fileReadOnly) {
                    spreadSheet.setSaveEnabled(true);
                    handler.emit('change');
                }
            });
            // the "Navigation" section of VS Code's Explorer (src/provider/navigationView.ts): the
            // sheets, sent again when one is added, removed, renamed or moved, the current one marked;
            // a click on one there shows it
            const sendSheets = () => {
                const names = spreadSheet.getSheetNames();
                handler.emit('navigation', { kind: 'sheet', count: names.length, names, current: spreadSheet.getActiveSheetIndex() });
            };
            spreadSheet.onSheetListChange(sendSheets);
            spreadSheet.onSheetChange((index) => handler.emit('navigationCurrent', index));
            handler.on('navigationReveal', (index: number) => spreadSheetRef.current?.activateSheet(Number(index)));
            sendSheets();
            initialFormattingRef.current = buildFormattingSnapshot(spreadSheet.getData());
        };

        handler.on("open", (payload) => {
            extRef.current = payload.ext ?? '';
            const fileReadOnly = payload.readOnly === true;
            readOnlyRef.current = fileReadOnly;
            setReadOnly(fileReadOnly);
            // a reload (the file changed on disk) shows the loading screen until the new version is drawn
            setLoading(true);
            const generation = ++loadGeneration;
            loadOfficeBuffer(payload).then(async (buffer) => {
                if (generation !== loadGeneration) {
                    return;
                }
                try {
                    await initSpreadsheet(buffer, payload, generation);
                } catch (e) {
                    const msg = (e as Error).message || String(e);
                    console.error(`Failed to load Excel file: ${msg}`, e);
                    setLoadError(msg);
                    setLoading(false);
                }
            }).catch(error => {
                const msg = (error as Error).message || String(error);
                console.error(`Failed to load Excel file: ${msg}`, error);
                setLoadError(msg);
                setLoading(false);
            });
        }).on("saveDone", () => {
            spreadSheetRef.current?.setSaveEnabled(false);
        }).emit("init")

        let themeTimer: ReturnType<typeof setTimeout>;
        const themeObserver = new MutationObserver(() => {
            clearTimeout(themeTimer);
            themeTimer = setTimeout(() => spreadSheetRef.current?.reRender(), 120);
        });
        themeObserver.observe(document.head, { childList: true, subtree: true });

        return () => {
            spreadSheetRef.current?.destroy();
            spreadSheetRef.current = null;
            setActiveSpreadsheet(null);
            themeObserver.disconnect();
            clearTimeout(themeTimer);
        };
    }, [message, handleSave, handleSaveAs, handleAutoFitColumns])

    return (
        <div className='excel-viewer'>
            {loadError && !loading && (
                <div className="excel-load-error">
                    <div className="excel-load-error-panel">
                        <svg className="excel-load-error-icon" width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden>
                            <circle cx="22" cy="22" r="20" stroke="currentColor" strokeWidth="1.8" />
                            <path d="M22 13v12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                            <circle cx="22" cy="31" r="1.8" fill="currentColor" />
                        </svg>
                        <h2 className="excel-load-error-title">{$t('common.failedOpenFile')}</h2>
                        <span className="excel-load-error-message">{loadError}</span>
                    </div>
                </div>
            )}
            {readOnly && !loading && !loadError && (
                <div className="excel-readonly-banner">
                    {t('viewer.readonlyBanner')}
                </div>
            )}
            {findPanel && !loading && !loadError && (
                <FindReplacePanel
                    ref={findReplacePanelRef}
                    spreadSheet={activeSpreadsheet}
                    mode={findPanel}
                    onClose={() => setFindPanel(null)}
                    readOnly={readOnly}
                    onChanged={() => {
                        if (!readOnlyRef.current) {
                            spreadSheetRef.current?.setSaveEnabled(true);
                        }
                    }}
                />
            )}
            <Modal
                open={saveAsVisible}
                title={t('button.saveAs')}
                onCancel={() => setSaveAsVisible(false)}
                footer={[
                    <Button key="cancel" onClick={() => setSaveAsVisible(false)} style={{ padding: '3px 12px', height: 'auto' }}>
                        {t('button.cancel')}
                    </Button>,
                    <Button key="ok" type="primary" onClick={() => void confirmSaveAs(saveAsFormat)} style={{ padding: '3px 12px', height: 'auto' }}>
                        {t('button.save')}
                    </Button>,
                ]}
                getContainer={() => document.body}
                centered
                width={360}
            >
                <div style={{ padding: '8px 0 16px' }}>
                    <div style={{ marginBottom: 12, opacity: 0.65, fontSize: 12 }}>
                        {t('viewer.chooseExportFormat')}
                    </div>
                    <Radio.Group
                        value={saveAsFormat}
                        onChange={e => setSaveAsFormat(e.target.value as string)}
                        style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                    >
                        {[
                            { value: 'xlsx', label: t('viewer.exportXlsxLabel'), desc: t('viewer.exportXlsxDesc') },
                            { value: 'csv', label: t('viewer.exportCsvLabel'), desc: t('viewer.exportCsvDesc') },
                            { value: 'xls', label: t('viewer.exportXlsLabel'), desc: t('viewer.exportXlsDesc') },
                            { value: 'ods', label: t('viewer.exportOdsLabel'), desc: t('viewer.exportOdsDesc') },
                        ].map(f => (
                            <Radio key={f.value} value={f.value} style={{ alignItems: 'flex-start' }}>
                                <span style={{ fontWeight: 500 }}>{f.label}</span>
                                <span style={{ display: 'block', fontSize: 11, opacity: 0.55, marginTop: 1 }}>{f.desc}</span>
                            </Radio>
                        ))}
                    </Radio.Group>
                </div>
            </Modal>
            <div id='container'></div>
        </div>
    )
}

export default function Excel() {
    return (
        <App className="excel-app" message={{ top: 16 }}>
            <ExcelViewer />
        </App>
    );
}
