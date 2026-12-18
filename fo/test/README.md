# Test Files

Sample files for testing the viewers by hand: open them in the Extension Development Host (F5) and check what the tables below list.

| Folder                          | Viewer       | Generated |
| ------------------------------- | ------------ | --------- |
| [`markdown/`](markdown/)         | Markdown     | No, written by hand ([its README](markdown/README.md)) |
| [`document/`](document/)         | Document     | Yes |
| [`spreadsheet/`](spreadsheet/)   | Spreadsheet  | Yes |
| [`parquet/`](parquet/)           | Parquet      | Yes |
| [`presentation/`](presentation/) | Presentation | Yes |
| [`pdf/`](pdf/)                   | PDF          | Yes |
| [`ebook/`](ebook/)               | eBook        | Yes |
| [`xmind/`](xmind/)               | xMind        | Yes |
| [`mermaid/`](mermaid/)           | None: Mermaid diagrams, for trying Mermaid editors | No, written by hand ([its README](mermaid/README.md)) |

## File Outlines section

The Explorer's **File Outlines** section (under the file tree) lists the headings of these samples, a click on one scrolling the viewer to it; the heading at the top of the view (the last one scrolled past) stays selected while scrolling or turning pages:

| File | What to check |
| ---- | ------------- |
| `markdown/Showcase.md` | "Release Notes", then its five sections under it; a heading typed or removed shows in the section a moment later. |
| `document/Sample.docx` | "Text Formatting" and "Long Section" with their parts, "Part Three" with its third-level heading. |
| `pdf/Document.pdf` | The same tree, from the PDF's bookmarks (the ones in the viewer's own sidebar). |
| `ebook/Sample.epub` | The four chapters, "A Section of Chapter Two" under the second one. |

Any other file, `presentation/Sample.pptx` or a text file, shows "The active editor has no outline." VS Code's own Outline section stays empty for all of them.

## Navigation section

The Explorer's **Navigation** section lists the pages, sheets or slides of these samples, the current one marked with a dot and selected; a click on one goes to it, and moving in the viewer moves the dot:

| File | What to check |
| ---- | ------------- |
| `pdf/Document.pdf` | Page 1 to Page 4; scrolling the PDF moves the dot. |
| `document/Sample.docx` | Page 1 to Page 4; scrolling the document moves the dot, a page added by typing shows a moment later. |
| `ebook/Sample.epub` | Page 1 to Page 7, the "x / 7" of the bottom bar; the arrows and the mouse wheel move the dot. |
| `parquet/Sample.parquet` | Page 1 to Page 10, each with its rows ("rows 1-50"); the top bar's `<` `>` and page field move the dot. |
| `spreadsheet/Sample.xlsx` | The sheets Data, Styles, Large and Empty; a sheet added, renamed, moved or deleted in the bottom bar shows at once. |
| `xmind/Sample.xmind` | The sheets Formats and Second sheet, in step with the tabs under the map. |
| `presentation/Sample.pptx` | Slide 1 to Slide 7, also with `foss-office.presentation.sidebar` set to `false`, the slide list gone. |

`markdown/Showcase.md`, or a text file, shows "The active editor has no pages, sheets or slides."

## Changed on disk

What every editor and viewer does when the open file is changed by another program or another VS Code window: a notification and a reload when it has no unsaved changes, a notification with a choice (**Keep My Changes** / **Load the New Version**) when it has some, only for the active tab. The file to try it with is [`markdown/Changed-On-Disk.md`](markdown/Changed-On-Disk.md); for the other viewers, a copy of one of their samples (`cp spreadsheet/comma-utf8.csv /tmp/people.csv`, then open `/tmp/people.csv`), changed with a command that fits it (`printf 'x,1\n' >> /tmp/people.csv`, or `cp` of another sample over it). Run the commands from `fo/test/`, and `git checkout markdown/Changed-On-Disk.md` afterwards.

| Step | What to check |
| ---- | ------------- |
| Open the file, no edits; `echo "Added by a terminal." >> markdown/Changed-On-Disk.md` | A notification "Changed-On-Disk.md changed on disk and was reloaded."; the spinner over the old version, then the new line under **Appended**. |
| The same command several times in a row, quickly | One notification and one reload, with every line. |
| `touch markdown/Changed-On-Disk.md` | Nothing: the content did not change. |
| Edit the file in the editor and save it (Ctrl+S) | Nothing: our own save is no external change. |
| Edit without saving; append a line from the terminal | A notification, bottom right: **Keep My Changes** keeps the edits (the next save writes them over the file: VS Code may first say the file on disk is newer, choose **Overwrite**); **Load the New Version** shows the file from disk and drops the edits. |
| Open another tab in front, append a line, append another one, then come back to the file | Nothing while the other tab is in front; coming back, one notification and one reload with both lines (or the notification with the choice, with unsaved edits). |
| Change it and change it back (`cp` a copy over it, then the original back) while another tab is in front | Nothing when coming back: the content is the one shown. |
| `cp markdown/Changed-On-Disk.md /tmp/x.md && echo "Replaced." >> /tmp/x.md && mv /tmp/x.md markdown/Changed-On-Disk.md` (a save by rename, as many editors do) | Reloaded, as for an append. |
| The same file open in a second VS Code window: edit and save it there | The first window reloads it (it is another program for it); the second shows nothing. |
| The same file open in two foss-office tabs of one window | Changed from a terminal: one notification, in the active tab; the other tab shows the new version when it comes to the front. |

## Regenerating

```sh
node test/generate-samples.mjs
```

It needs `npm install`, plus [pandoc](https://pandoc.org/) and [LibreOffice](https://www.libreoffice.org/) on the PATH. The `.docx`, `.pptx` and `.epub` files are made by pandoc from the Markdown in [`sources/`](sources/): edit those, not the generated files. Every other file is built by the script with the libraries the extension already uses (ExcelJS, SheetJS, hyparquet-writer, pdf-lib, JSZip).

## Document

| File            | What to check |
| --------------- | ------------- |
| `Sample.docx`   | Headings 1 to 3, bold/italic/strikethrough, sub- and superscript, a link, a footnote, a block quote, nested bullet and numbered lists, a table with aligned columns, an image, a code block, page breaks, Unicode (accents, Chinese, Japanese, Cyrillic, Arabic, emoji). Edit, save, reopen. |
| `Template.dotx` | The same document as a Word template: it opens in the same editor. |

## Spreadsheet

| File                     | What to check |
| ------------------------ | ------------- |
| `Sample.xlsx`            | **Data**: frozen header row, text, currency, dates, booleans, percentages, formulas (`=C2*D2`, `SUM`), hyperlinks, a cell note, a drop-down list validation, a line break in a cell. **Styles**: number formats (currency after and before the number, thousands, scientific, fraction, date and time, negatives in red), bold, italic, underline, strikethrough, colors, fonts, fills, borders, alignment, wrapped text, a merged cell, a tab color. **Large**: 2,000 rows × 20 columns, for scrolling. **Empty**: an empty sheet. |
| `Template.xltx`          | The same workbook as an Excel template. |
| `Sample.xls`, `Sample.ods` | The same workbook without the Large sheet, read with SheetJS: values and number formats, no styles. |
| `comma-utf8.csv`         | UTF-8, LF, comma: quoted fields holding commas, quotes and a line break, empty cells, Chinese characters. |
| `semicolon-bom-crlf.csv` | UTF-8 with a BOM, CRLF line ends, semicolon delimiter, decimal commas. Saving must keep the BOM and the CRLF. |
| `comma-windows1252.csv`  | Windows-1252 (accents, `€`): detected as a Western encoding, not UTF-8. |
| `comma-gbk.csv`          | GBK (Chinese): detected as GBK. |
| `tab.tsv`                | Tab separated. |
| `single-column.csv`      | One column, no delimiter, with a blank line that must stay. |

## Parquet

| File             | What to check |
| ---------------- | ------------- |
| `Sample.parquet` | 500 rows of INT32, INT64, DOUBLE, FLOAT, STRING (with Unicode), BOOLEAN and TIMESTAMP columns, with null values. The **Schema** section of the Explorer: 500 rows, `hyparquet` as author, the 9 columns with their types and icons; it goes away on another editor and comes back on this one. The top bar: the save icon, then the pages: type 7 and Enter shows rows 301-350, 99 goes to page 10, 0 to page 1, Escape puts back the current page; no spinner arrows in the field, its selected text in VS Code's accent color. Edit a cell, save, reopen. |

## Presentation

| File             | What to check |
| ---------------- | ------------- |
| `Sample.pptx`    | 7 slides, 4:3: a title slide, bullets with nesting and speaker notes, two columns, an image, a table, Unicode, a last slide. |
| `Slideshow.ppsx` | The same deck as a slide show, in 16:9: the slide fills a wide view without bands. |
| `Template.potx`  | The same deck as a template, dark: white text, bullets and numbers on a black background, the table's cells dark. Every colour is explicit (the master's background, each run, bullet and cell): a theme-based dark deck shows black text in this viewer and in LibreOffice's "automatic" colour. |

With `"foss-office.presentation.sidebar": false`, any of them opens without the slide list, the slide taking the whole width; the arrow keys and the mouse wheel still change slide. Setting it back to `true` while the deck is open brings the list back, its thumbnails drawn then. With the list shown, dragging its right edge left past half its default width (110 px) closes it when the mouse is released and sets the setting to `false` in the user settings; dragged back before release, the list comes back at its narrowest. Without the list, hovering the viewer's left edge shows the tooltip "Drag to the right to show the slide list"; dragging that edge right past 110 px brings the list out at 220 px (wider if dragged further), and releasing there sets the setting back to `true`; the right arrow, with the edge focused, does the same.

## PDF

| File           | What to check |
| -------------- | ------------- |
| `Document.pdf` | The document sample printed by LibreOffice: an outline (bookmarks) for the sidebar, links, an image, selectable text. |
| `Pages.pdf`    | 40 pages of mixed sizes (A4 portrait and landscape, Letter, A5), for the scrolling, spread and zoom settings. Search for `needle12` to find page 12. |

## eBook

| File                       | What to check |
| -------------------------- | ------------- |
| `Sample.epub`              | A cover, a table of contents with a nested section, a footnote, a link to another chapter, an image, a table, Unicode, a long chapter for pagination, the font, size and line height settings. |
| `Alice-in-Wonderland.epub` | A real book, for the README screenshots: Lewis Carroll's *Alice's Adventures in Wonderland*, with its colored cover, in the public domain, from [Project Gutenberg](https://www.gutenberg.org/ebooks/11). Not generated; changed by hand so that its first two pages show the cover next to text: the cover moved to the start of the first text page (Project Gutenberg's header), the separate cover page out of the reading order. In the dark theme, that header's title, author and dates are white (the book's CSS resets their color to black). |

## xMind

| File           | What to check |
| -------------- | ------------- |
| `Sample.xmind` | Two sheets. **Formats**: a root with 8 branches 3 levels deep, labels, a note and a link (Markdown), markers (Document), an image (xMind), a summary (Spreadsheet), a relationship between two topics (Document and Parquet). Edit, save, reopen in XMind. |
