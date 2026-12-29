# Obsidian Test Vault

A multi-file Markdown test set that mimics an Obsidian vault, for manual testing of foss-office / Vditor.

## Folder Structure

```
test/markdown/
├── README.md           ← this file; the folder, browsed, is the README screenshot of the folder page
├── Home.md             ← start from this file
├── Callouts.md         ← callout tests
├── Showcase.md         ← tables, code, math, a Mermaid diagram (the README screenshot)
├── Popups.md           ← one sample per editor popup (front matter, links, image, HTML, footnote...)
├── Front-Matter-Title.md ← a front matter title: Heading 1 grayed out, the `#` heading removed on save
├── Saved-As-Written.md ← what Lute drops, kept on save: block IDs, reference titles, [TOC]
├── Mermaid-Diagrams.md ← one Mermaid diagram per type
├── Html-In-Tables.md  ← HTML in table cells: <br>, a list, details, entities, spaces before tags
├── Folder-Navigation.md ← browsing folders: Browse Folder, the Previous link, README fallbacks
├── Find.md             ← the find bar: searches written with Markdown or HTML find the text as shown
├── Inline-Code-Wrap.md ← inline code split over lines: no empty first line, in a table cell or a paragraph
├── Changed-On-Disk.md ← to change from a terminal while open: reloaded, or a choice when it has unsaved changes
├── Folders/             ← the folders it browses
│   ├── With README.markdown/
│   │   ├── README.markdown
│   │   └── Nested/
│   ├── With plain README/
│   │   └── README
│   └── Without README/
├── Projects/
│   ├── Vditor.md
│   └── Roadmap.md
├── Notes/
│   ├── Meeting-Notes.md
│   └── Daily-2026-06-24.md
└── Reference/
    ├── API.md
    └── Glossary.md
```

## Covered Syntax

| Syntax | Example | Main locations |
| --- | --- | --- |
| WikiLink | `[[Home]]`, `[[Projects/Vditor|alias]]` | Links between all files |
| Embed | `![[Notes/Meeting-Notes]]` | Home, Vditor, Callouts |
| Block ID | `^block-id` at the end of a paragraph | API, Glossary, Meeting-Notes |
| Block link | `[[page#^block-id]]`, `[[#^id]]` | Daily, Vditor, Glossary |
| Tooltip | `[text](url "tooltip")`, `![alt](src "tooltip")` | Home, Popups, `Folders/With README.markdown` (read-only page) |
| Tag | `#obsidian/test` | Frontmatter and body of each file |
| Callout | `> [!NOTE]` and others | Callouts.md, each note |

## Suggested Test Steps

1. Open `Home.md` in the extension.
2. Open the files under `Projects/`, `Notes/` and `Reference/` one after another and check how wikilinks render.
3. Edit wikilinks, callouts and tags, save, and check that the Markdown source round-trips correctly.
4. Open `Callouts.md` and check the five built-in callout types and the custom types.
5. In `Reference/Glossary.md`, check same-page and cross-page block references such as `[[#^sample-block]]`.
6. Open `Popups.md` and edit each sample in its popup (front matter, link, reference link, image, inline and block HTML, footnote, code block language, table menus), save, and check that the source is unchanged.
7. Open `Html-In-Tables.md` in both edit modes, check that each cell shows what its HTML says, save, and check that the first table is unchanged and the second one converted to Markdown as it says.
8. Open `Find.md` in both edit modes and type each search of its table in the find bar: each finds the words it says.
9. Open `Popups.md` in both edit modes: the toolbar's code button inserts a code block at the caret, Alt+click on it turns the selected words into inline code, and a click with the caret in inline code (such as `Alt+Enter`) removes it.
10. Open `Inline-Code-Wrap.md` in both edit modes: each code of the table split over several lines starts with its first letters, never with a line holding only its background; narrow the window for the paragraph's codes, then save: the codes are saved as written.
11. Open `Mermaid-Diagrams.md` in both edit modes: each diagram is drawn, without a render error; save, and check that the `mermaid` blocks are unchanged.

## File Relationships (Overview)

```
Home ──┬── Projects/Vditor ── Reference/API
       │         │
       ├── Projects/Roadmap
       │
       ├── Notes/Meeting-Notes ── Notes/Daily-2026-06-24
       │
       ├── Reference/Glossary
       │
       └── Callouts.md
```
