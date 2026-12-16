import { createMarkdownValueReader } from "./imagePath.js";

function loadRes(url) {
    return fetch(url).then(r => r.text())
}

const isMac = navigator.userAgent.includes('Mac OS');
// Ctrl+Alt+E (Ctrl+Cmd+E on a Mac), in the format vditor gives its buttons' shortcuts
const shortcutTip = isMac ? '⌃⌘E' : 'Ctrl+Alt+E';
// Ctrl+S, in the format vditor gives its buttons' shortcuts (Bold <Ctrl+B>, ⌘B on a Mac)
const saveShortcutTip = isMac ? '⌘S' : 'Ctrl+S';
// Ctrl+F, and the key whose click on the find button replaces (Option on a Mac)
const findShortcutTip = isMac ? '⌘F' : 'Ctrl+F';
const altKeyTip = isMac ? '⌥' : 'Alt';

export async function getToolbar(resPath, i18n, onSave = null, isWeb = false, onInsertMermaid = null, readOnly = false) {
    const codicon = (name) => `<span class="codicon codicon-${name}" aria-hidden="true"></span>`;
    const exportItem = (name, type, icon) => ({
        name,
        tip: i18n[name],
        className: 'right',
        icon: codicon(icon),
        click() {
            // VS Code's accent, which the exports use like the editor
            const accent = getComputedStyle(document.documentElement).getPropertyValue('--vscode-focusBorder').trim()
            handler.emit('export', { type, accent })
        }
    });
    // the exports need the desktop: Chromium, the file system
    const exports = isWeb ? [] : [
        exportItem('exportPdf', 'pdf', 'file-pdf'),
        exportItem('exportDocx', 'docx', 'file-text'),
        exportItem('exportHtml', 'html', 'file-code'),
    ];
    return [
        'outline',
        // the find bar: a click searches, Alt+click (Option+click) replaces (vditor/src/ts/toolbar/Find.ts);
        // a read-only page has no replace
        {
            name: 'find',
            tip: readOnly
                ? `${i18n.find} <${findShortcutTip}>` // i18n-ignore: the shortcut
                : i18n.findTip.replace('{shortcut}', findShortcutTip).replace('{alt}', altKeyTip),
        },
        '|',
        {
            name: 'edit-in-vscode',
            tip: i18n.editInVscode.replace('{shortcut}', shortcutTip),
            className: 'right',
            icon: codicon('vscode'),
            click() {
                handler.emit("editInVSCode", true)
            }
        },
        {
            name: 'save',
            tip: `${i18n.save} <${saveShortcutTip}>`, // i18n-ignore: the shortcut
            className: 'right',
            icon: codicon('save'),
            click() {
                onSave?.()
            }
        },
        "undo",
        "redo",
        ...exports,
        "|",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "list",
        "ordered-list",
        "check",
        "|",
        "bold",
        "italic",
        "strike",
        "|",
        "link",
        'upload',
        // a new Mermaid diagram at the caret, ready to be edited; Alt+click (Option+click) imports a
        // .mmd file instead (resource/markdown/index.js)
        {
            name: 'insert-mermaid',
            tip: i18n.insertMermaidTip.replace('{alt}', altKeyTip),
            icon: codicon('type-hierarchy-sub'),
            click(event) {
                onInsertMermaid?.(!!event?.altKey)
            }
        },
        "table",
        "quote",
        // a code block, or inline code on Alt+click (vditor/src/ts/toolbar/Code.ts)
        {
            name: 'code',
            tip: i18n.codeTip.replace('{alt}', altKeyTip),
        },
        // WYSIWYG / instant rendering, at the right end (vditor/src/assets/less/_toolbar.less)
        "edit-mode",
    ]
}

/** Grays out the PDF and DOCX export buttons while one of those exports runs; clicks are then ignored */
export function disableSlowExports(disabled) {
    for (const button of document.querySelectorAll('.vditor-toolbar [data-type="exportPdf"], .vditor-toolbar [data-type="exportDocx"]')) {
        button.classList.toggle('vditor-menu--disabled', disabled);
    }
}

function matchShortcut(hotkey, event) {

    const matchAlt = hotkey.match(/!/) != null == event.altKey
    const matchMeta = hotkey.match(/⌘/) != null == event.metaKey
    const matchCtrl = hotkey.match(/\^/) != null == event.ctrlKey
    const matchShifter = hotkey.match(/\+/) != null == event.shiftKey

    if (matchAlt && matchCtrl && matchShifter && matchMeta) {
        return hotkey.match(new RegExp(`\\b${event.key}\\b`, "i"))
    }

}


const isInsideCodeMirrorTarget = (target) => {
    const node = target?.nodeType === 1 ? target : target?.parentElement;
    return !!node?.closest?.(".vditor-code-block--cm .cm-editor");
};

export const bindShortcut = (handler, editor, workspaceBaseUrl = '') => {
    const getMarkdownValue = createMarkdownValueReader(() => editor, workspaceBaseUrl);
    let _exec = document.execCommand.bind(document)
    document.execCommand = (cmd, ...args) => {
        if (cmd === 'delete') {
            setTimeout(() => {
                return _exec(cmd, ...args)
            })
        } else {
            return _exec(cmd, ...args)
        }
    }
    window.addEventListener('keydown', async e => {
        if (matchShortcut('^⌘e', e) || matchShortcut('^!e', e)) {
            e.stopPropagation();
            e.preventDefault();
            return handler.emit("editInVSCode", true);
        }

        if (e.code == 'F12') return handler.emit('developerTool')
        if (isCompose(e)) {
            switch (e.code) {
                case 'KeyS':
                    // the formatted text, shown in the editor once saved (resource/markdown/index.js)
                    if (window.__officeMarkdownSave) {
                        window.__officeMarkdownSave();
                    } else {
                        vscodeEvent.emit("doSave", getMarkdownValue());
                        editor.markSaved();
                    }
                    e.stopPropagation();
                    e.preventDefault();
                    break;
                case 'KeyV':
                    if (isInsideCodeMirrorTarget(e.target) || isInsideCodeMirrorTarget(document.activeElement)) {
                        return;
                    }
                    if (e.shiftKey) {
                        const text = await navigator.clipboard.readText();
                        if (text) document.execCommand('insertText', false, text.trim());
                        e.stopPropagation();
                    }
                    else if (document.getSelection()?.toString()) {
                        // vscode webview only: fix selected text not being cleared after cut
                        document.execCommand("delete")
                    }
                    e.preventDefault();
                    break;
            }
        }
    }, isMac ? true : undefined)

    window.onresize = () => {
        document.getElementById('vditor').style.height = '100%'
    }
}
