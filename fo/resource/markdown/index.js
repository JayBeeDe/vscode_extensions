import { getToolbar, bindShortcut, disableSlowExports, } from "./util.js";
import { observeWorkspaceAbsoluteImages, createMarkdownValueReader, restoreWorkspaceBaseUrls, } from "./imagePath.js";
import { mapVscodeLanguageToVditorLang } from "./lang.js";

/** URL of a reference-style link: the "[label]: url" definition (labels ignore case). */
function findReferenceDefinition(markdown, label) {
  const escaped = label.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const match = new RegExp(`^ {0,3}\\[${escaped}\\]:\\s*(?:<([^>]*)>|(\\S+))`, 'im').exec(markdown || '');
  return match ? (match[1] ?? match[2]) : '';
}

/**
 * A mermaid diagram not drawn yet (it shows its spinner), in a block's preview (wysiwyg, ir) or the
 * preview pane (sv); the block's source, also .language-mermaid, is never drawn. mermaidRender marks a
 * diagram processed once drawn, or failed; until then it holds its source.
 */
const PENDING_DIAGRAM = ':is(.vditor-wysiwyg__preview, .vditor-ir__preview, .vditor-preview) .language-mermaid:not([data-vditor-mermaid-processed]):not(:empty)';
/** The longest the loading screen waits for the diagrams: a mermaid script that never loads */
const DIAGRAMS_TIMEOUT = 30000;

/**
 * Resolves once every mermaid diagram of the file is drawn: the file's loading screen and its status
 * bar entry last until then (foss-office.markdown.waitForAllMermaidDiagrams), a save waits for it.
 * Resolves at once when there is none (checked after the editor's deferred renders), at the latest
 * after DIAGRAMS_TIMEOUT.
 */
function whenDiagramsDrawn(root) {
  return new Promise((resolve) => {
    if (!root) {
      resolve();
      return;
    }
    let observer;
    let timer;
    const finish = () => {
      observer?.disconnect();
      clearTimeout(timer);
      resolve();
    };
    setTimeout(() => {
      if (!root.querySelector(PENDING_DIAGRAM)) {
        finish();
        return;
      }
      observer = new MutationObserver(() => {
        if (!root.querySelector(PENDING_DIAGRAM)) {
          finish();
        }
      });
      observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-vditor-mermaid-processed'] });
      timer = setTimeout(finish, DIAGRAMS_TIMEOUT);
    }, 0);
  });
}

/**
 * Reports the diagrams left to draw, whenever their number changes (the file opening, a diagram
 * edited, the mermaid theme changed): the extension shows "Loading 3 remaining Mermaid diagrams of
 * Markdown notes.md..." in the status bar and sends the text back, which each diagram's spinner shows
 * under it (data-loading-label). On the diagrams themselves: a property set on the editor would
 * restyle the whole document at each count, freezing a long one.
 */
function trackDiagrams(root) {
  if (!root) {
    return;
  }
  let label = '';
  const showLabel = (pending) => {
    for (const diagram of pending) {
      if (diagram.getAttribute('data-loading-label') !== label) {
        diagram.setAttribute('data-loading-label', label);
      }
    }
  };
  handler.on('mermaidLoadingLabel', (text) => {
    label = text || '';
    showLabel(root.querySelectorAll(PENDING_DIAGRAM));
  });
  let reported = 0;
  const update = () => {
    const pending = root.querySelectorAll(PENDING_DIAGRAM);
    // a diagram drawn again (edited, theme changed) gets the current text until the next one
    showLabel(pending);
    if (pending.length !== reported) {
      reported = pending.length;
      handler.emit('mermaidLoading', pending.length);
    }
  };
  new MutationObserver(update).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-vditor-mermaid-processed'] });
  // the editor's first diagrams are added after it is ready
  setTimeout(update, 0);
}

/**
 * Mermaid's script, the one the editor draws its diagrams with (vditor/src/ts/markdown/mermaidRender.ts):
 * loaded the same way, its id set once loaded, so the editor does not load it again.
 */
function loadMermaid(cdn) {
  if (window.mermaid && document.getElementById('vditorMermaidScript')) return Promise.resolve(window.mermaid);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${cdn}/dist/js/mermaid/mermaid.min.js`;
    script.async = true;
    script.onload = () => {
      if (!document.getElementById('vditorMermaidScript')) script.id = 'vditorMermaidScript';
      else script.remove();
      resolve(window.mermaid);
    };
    script.onerror = () => reject(new Error('Mermaid could not be loaded'));
    document.head.appendChild(script);
  });
}

/** A ```mermaid block of `code`, its fence longer than any run of backticks starting a line of it. */
function mermaidBlock(code) {
  const text = code.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  const longest = Math.max(2, ...[...text.matchAll(/^\s*(`+)/gm)].map(match => match[1].length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}mermaid\n${text}\n${fence}`;
}

handler.on("open", (md) => {
  // the loading screen stays until the editor is ready, or its setup fails
  openMarkdown(md).catch((error) => {
    console.error(error);
    window.setDocumentLoading(false);
  });
}).emit("init")

/**
 * foss-office.markdown.sidebar: `auto` opens the outline sidebar when the file opens with headings
 * (headings added later don't open it), `none` keeps it closed. Only at opening: the Outline button
 * shows or hides it afterwards, and that is not remembered.
 */
function openOutlineIfHeadings(editor, sidebar) {
  const vditor = editor?.vditor;
  if (sidebar === 'none' || !vditor) return;
  const content = vditor[vditor.currentMode]?.element;
  if (!content?.querySelector('h1, h2, h3, h4, h5, h6')) return;
  vditor.options.outline.enable = true;
  vditor.outline.toggle(vditor, true);
}

/** The editor's headings, in the current mode: the top-level h1-h6, as its own outline lists them */
function editorHeadings(vditor) {
  const content = vditor[vditor.currentMode]?.element;
  return content ? Array.from(content.children).filter((element) => /^H[1-6]$/.test(element.tagName)) : [];
}

/** A heading's text, without the IR mode's `## ` marker */
function headingTitle(heading) {
  const clone = heading.cloneNode(true);
  clone.querySelectorAll('.vditor-ir__marker, wbr').forEach((node) => node.remove());
  return clone.textContent.replace(/\s+/g, ' ').trim();
}

/**
 * The "File Outlines" section of VS Code's Explorer (src/provider/outlineView.ts): the headings are sent
 * when the file opens and again whenever they change (an edit, the edit mode switched); a click on
 * one there scrolls the editor to it. A heading's id is its number in the document. The heading at the
 * top of the view (the last one scrolled past, else the first) is sent too, as the view scrolls.
 */
function trackOutline(editor) {
  const vditor = editor?.vditor;
  if (!vditor) return;
  let sent = null;
  let timer = null;
  let sentCurrent = null;
  let currentTimer = null;
  const sendCurrent = () => {
    currentTimer = null;
    const content = vditor[vditor.currentMode]?.element;
    const headings = editorHeadings(vditor);
    if (!content || !headings.length) return;
    // a heading scrolled to sits 15 px below the top (outlineReveal)
    const top = content.getBoundingClientRect().top + 20;
    let current = 0;
    headings.forEach((heading, index) => {
      if (heading.getBoundingClientRect().top <= top) current = index;
    });
    if (String(current) === sentCurrent) return;
    sentCurrent = String(current);
    handler.emit('outlineCurrent', sentCurrent);
  };
  vditor.element.addEventListener('scroll', () => {
    if (!currentTimer) currentTimer = setTimeout(sendCurrent, 100);
  }, { capture: true, passive: true });
  const send = () => {
    timer = null;
    const headings = editorHeadings(vditor).map((heading, index) => ({
      id: String(index),
      title: headingTitle(heading) || '…',
      level: Number(heading.tagName[1]),
    }));
    const json = JSON.stringify(headings);
    if (json === sent) return;
    sent = json;
    handler.emit('outline', headings);
    sentCurrent = null;
    sendCurrent();
  };
  // after the edits of a keystroke settle: the headings are not read at each change
  new MutationObserver(() => {
    if (!timer) timer = setTimeout(send, 300);
  }).observe(vditor.element, { subtree: true, childList: true, characterData: true });
  send();
  handler.on('outlineReveal', (id) => {
    const content = vditor[vditor.currentMode]?.element;
    const heading = editorHeadings(vditor)[Number(id)];
    if (!content || !heading) return;
    // as the editor's own outline: the search ends, the heading a little below the top
    vditor.hideFindBar?.();
    content.scrollTop += heading.getBoundingClientRect().top - content.getBoundingClientRect().top - 15;
  });
}

async function openMarkdown(md) {
  /**
   * Shows a search result: the find bar on the match. The match's number among the source's
   * occurrences is its number among the rendered ones, unless markup (a link's URL, a code block's
   * hidden text) holds some: then the last one is shown.
   */
  const revealMatch = ({ text, occurrence }) => {
    if (text) {
      editor.revealFindMatch(text, occurrence);
    }
  };
  const { content, rootPath, workspaceBaseUrl, documentCacheId, pendingFragment, pendingMatch, config, fileName, exporting } = md;
  window.__officeMarkdownFileName = fileName || 'Note';
  const {
    language, i18n, isWeb, isDev, markdown,
    editMode, sidebar, theme, pageTheme, codeMirrorTheme, mermaidTheme, editorSettings, waitForAllMermaidDiagrams,
    readOnly
  } = config;
  if (isWeb) {
    document.body.classList.add('is-web')
  }
  let editor;
  const readMarkdown = createMarkdownValueReader(() => editor, workspaceBaseUrl);
  // the Markdown written to the file follows markdownlint's rules (vditor/src/ts/markdown/lintFormat.ts)
  const formatForFile = (text) => editor?.formatMarkdown ? editor.formatMarkdown(text, fileName) : text;
  const getMarkdownValue = () => formatForFile(readMarkdown());
  /** the formatted text, shown in the editor when it differs: on save, not while typing */
  const saveNow = () => {
    const formatted = getMarkdownValue();
    handler.emit('doSave', formatted);
    if (formatted !== readMarkdown()) {
      editor.setValue(Vditor.prepareMarkdown(formatted));
    }
    editor?.markSaved();
  };
  // a save while diagrams are being drawn waits for the last one, then saves the text as it is then
  // (edits made meanwhile included); saves asked meanwhile are that one
  let pendingSave = null;
  const saveFormatted = () => {
    if (!pendingSave) {
      pendingSave = whenDiagramsDrawn(document.getElementById('vditor')).then(() => {
        pendingSave = null;
        saveNow();
      });
    }
    return pendingSave;
  };
  window.__officeMarkdownSave = saveFormatted;
  // `#word` is an Obsidian tag only with foss-office.markdown.useObsidianTags (MD018)
  const obsidianTags = !!markdown?.useObsidianTags;
  editor = new Vditor('vditor', {
    value: Vditor.prepareMarkdown(content),
    cdn: rootPath,
    height: '100%',
    // hidden at start: foss-office.markdown.sidebar opens it in after(), once the headings are known
    outline: {
      position: 'left',
      enable: false,
    },
    cache: {
      id: documentCacheId,
      focusHost: 'vscode',
    },
    // a folder's listing: its icons need the WYSIWYG mode's links (_folderView.less)
    mode: readOnly ? 'wysiwyg' : editMode,
    colorTheme: theme,
    pageTheme,
    editorSettings,
    codeMirrorTheme,
    mermaidTheme,
    lang: mapVscodeLanguageToVditorLang(language),
    i18n,
    tab: '\t',
    // a folder's listing (folderView.ts): read, never edited
    readOnly: !!readOnly,
    toolbar: await getToolbar(rootPath, i18n, () => {
      saveFormatted();
    }, isWeb, (importFile) => {
      // Alt+click: a .mmd file picked by the extension (importMermaid), checked, then inserted
      if (importFile) {
        handler.emit('importMermaid');
        return;
      }
      // a small flowchart to start from, drawn at once, its code edited with a click on it
      editor.insertMarkdown('\n```mermaid\nflowchart LR\n    A[Start] --> B[End]\n```\n');
    }, !!readOnly),
    onLinkClick(payload, event, vditor) {
      const isCompose = event.metaKey || event.ctrlKey;
      // WYSIWYG: a click follows a link (not a linked image: its click opens the image's popup),
      // Alt+click opens the link's popup instead (vditor/src/ts/wysiwyg/index.ts)
      const clickFollows = vditor?.currentMode === 'wysiwyg'
        && (payload.type === 'link' || payload.type === 'link-ref')
        && payload.element?.tagName !== 'IMG';
      // in a folder's listing, a link opens in its place, or in a tab of its own (see below)
      let newTab = false;
      if (readOnly) {
        // nothing to edit: a click follows the link, a double click once only; Ctrl/⌘+click or
        // a middle click, in a new tab
        const middleClick = payload.action === "auxclick" && event.button === 1;
        if (payload.action !== "click" && !middleClick) {
          return;
        }
        newTab = isCompose || middleClick;
      } else if (clickFollows) {
        // a double click is two clicks: the first one has followed the link; the click ending a
        // drag that selected text does not follow it
        if (payload.action !== 'click' || event.altKey || !getSelection().isCollapsed) {
          return;
        }
      } else if (payload.action !== "dblclick" && !(payload.action === "click" && isCompose)) {
        return;
      }
      if (payload.type === "footnote-ref") {
        editor.scrollToBlock(`footnote:${payload.href}`);
        return;
      }
      if (payload.type === "tag") {
        // a tag is no file: search the workspace for it, as Obsidian does
        handler.emit("searchTag", payload.href);
        return;
      }
      let uri = payload.href;
      if (payload.type === "link-ref") {
        // [text][label]: the target is in the "[label]: url" definition
        uri = findReferenceDefinition(getMarkdownValue(), payload.href);
        if (!uri) return;
      }
      if (uri?.startsWith("#")) {
        editor.scrollToBlock(uri);
        return;
      }
      if (payload.type === "wikilink" || payload.type === "wikilink-embed") {
        const hashIndex = uri.indexOf("#");
        const page = hashIndex < 0 ? uri : uri.slice(0, hashIndex);
        const fragment = hashIndex < 0 ? "" : uri.slice(hashIndex + 1);
        if (!page && fragment) {
          editor.scrollToBlock(fragment);
          return;
        }
        uri = `wiki:${payload.href}`;
      }
      handler.emit("openLink", newTab ? { uri, newTab } : uri);
    },
    debugger: isDev,
    wysiwygInputPerf: isDev && false,
    changeEditMode(mode) {
      handler.emit('editMode', mode)
    },
    changeEditorFontSize(size) {
      handler.emit('editorFontSize', size)
    },
    // the editor's messages (a copy that failed) show as VS Code notifications
    notify(text, level) {
      handler.emit('notify', { level, text })
    },
    input(content) {
      handler.emit("save", formatForFile(restoreWorkspaceBaseUrls(content, workspaceBaseUrl)))
    },
    upload: {
      url: '/image',
      accept: 'image/*',
      handler(files) {
        const file = files[0];
        const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
        let reader = new FileReader();
        reader.readAsBinaryString(file);
        reader.onloadend = () => {
          handler.emit("img", { data: reader.result, ext })
        };
      }
    },
    preview: {
      math: {
        macros: markdown?.math?.macros ?? {},
      },
      markdown: {
        obsidian: false,
        callout: true,
        obsidianWikiLink: true,
        obsidianTag: obsidianTags,
      },
    },
    after() {
      // a folder's listing (folderView.ts): to read and follow its links, not to edit
      if (readOnly) {
        editor.vditor.element.classList.add('vditor--readonly');
        // the custom buttons that change or export the page are grayed out too
        editor.disabled(['insert-mermaid', 'exportPdf', 'exportDocx', 'exportHtml']);
      }
      openOutlineIfHeadings(editor, sidebar);
      trackOutline(editor);
      // the file shows once its diagrams are drawn, or at once, each diagram with its own spinner
      const root = document.getElementById('vditor');
      if (waitForAllMermaidDiagrams) {
        whenDiagramsDrawn(root).then(() => {
          window.setDocumentLoading(false);
          trackDiagrams(root);
        });
      } else {
        window.setDocumentLoading(false);
        trackDiagrams(root);
      }
      observeWorkspaceAbsoluteImages(document.getElementById('vditor'), workspaceBaseUrl);
      // PDF and DOCX grayed out while an export runs; on a read-only page, always
      const setSlowExportsBusy = (busy) => disableSlowExports(!!busy || !!readOnly);
      setSlowExportsBusy(exporting);
      handler.on('exporting', setSlowExportsBusy);
      handler.on('theme', (theme) => {
        editor.setColorTheme(theme);
      });
      handler.on('markdownConfig', (update) => {
        if (update.theme !== undefined) {
          editor.setPageTheme(update.theme);
        }
        if (update.codeMirrorTheme !== undefined) {
          editor.setCodeMirrorTheme(update.codeMirrorTheme);
        }
        if (update.mermaidTheme !== undefined) {
          editor.setMermaidTheme(update.mermaidTheme);
        }
        if (update.editMode !== undefined && !readOnly) {
          editor.switchEditMode(update.editMode);
        }
        if (update.editorSettings !== undefined) {
          editor.setEditorSettings(update.editorSettings);
        }
      });
      // an update that arrives while the front-matter editor has focus is applied when it loses
      // it: replacing the content would steal the focus, dropping it would lose the update
      let pendingUpdate = null;
      const applyUpdate = (content) => {
        if (getMarkdownValue() === content) {
          return;
        }
        editor.setValue(Vditor.prepareMarkdown(content));
        editor.markSaved();
      };
      // the file changed on disk, reloaded (src/common/externalChange.ts): the spinner over the old
      // version until the new one is drawn
      let reloads = 0;
      handler.on("reload", content => {
        const reload = ++reloads;
        pendingUpdate = null;
        window.setDocumentLoading(true);
        // the spinner is painted first
        requestAnimationFrame(() => setTimeout(() => {
          if (reload !== reloads) return;
          try {
            applyUpdate(content);
          } finally {
            requestAnimationFrame(() => requestAnimationFrame(() => {
              if (reload === reloads) window.setDocumentLoading(false);
            }));
          }
        }, 0));
      })
      handler.on("update", content => {
        const focusedFrontMatter = document.querySelector("[data-type='yaml-front-matter'].vditor-code-block--cm .cm-editor.cm-focused");
        if (focusedFrontMatter) {
          if (pendingUpdate === null) {
            focusedFrontMatter.addEventListener('focusout', () => {
              const latest = pendingUpdate;
              pendingUpdate = null;
              if (latest !== null) applyUpdate(latest);
            }, { once: true });
          }
          pendingUpdate = content;
          return;
        }
        pendingUpdate = null;
        applyUpdate(content);
      })
      handler.on("insertImageMarkdown", (markdown) => {
        editor.insertMarkdown(markdown);
      })
      // a .mmd file's text (the toolbar's Mermaid button, Alt+click): inserted as a mermaid block
      // when Mermaid can parse it, otherwise the extension says why (importMermaidInvalid)
      handler.on("importedMermaid", async ({ name, code }) => {
        try {
          const mermaid = await loadMermaid(rootPath);
          await mermaid.parse(code);
        } catch (error) {
          handler.emit('importMermaidInvalid', { name, error: String(error?.message ?? error).split('\n')[0] });
          return;
        }
        editor.insertMarkdown(`\n${mermaidBlock(code)}\n`);
      })
      handler.on("gotoBlock", (fragment) => {
        if (fragment) {
          editor.scrollToBlock(fragment);
        }
      })
      // a search result clicked in VS Code's Search view
      handler.on("revealMatch", revealMatch)
      // nothing is remembered from an earlier opening: the top of the file, the caret at its start
      editor.restoreDocumentSession(true)
      if (pendingFragment) {
        editor.scrollToBlock(pendingFragment);
      }
      if (pendingMatch) {
        revealMatch(pendingMatch);
      }
    }
  })
  bindShortcut(handler, editor, workspaceBaseUrl);
}
