<!-- markdownlint-disable MD033 -->
# foss-mermaid

<p align="center">
  <img src="images/logo.png" title="foss-mermaid" alt="foss-mermaid: visual editor for Mermaid diagrams in VS Code" width="256" />
</p>

<p align="center">
  <b>Draw and edit your Mermaid diagrams with the mouse, without leaving VS Code.</b><br>
  Free and open source software: no paid tier, no account, no "pro" version. Ever.
</p>

foss-mermaid is a free, open-source (GPL-3.0) visual editor for [Mermaid](https://mermaid.js.org/) diagrams in Visual Studio Code, VSCodium and vscode.dev. It opens `.mmd` and `.mermaid` files as a diagram you change by drag and drop, keeps the Mermaid code in sync, exports to SVG and PNG, and works offline with no telemetry.

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=JayBeeDe.foss-mermaid" title="Get it on the VS Code Marketplace"><img src="../.github/images/get-it-on-marketplace.png" alt="Get it on the VS Code Marketplace" width="280" height="64" /></a>
  <a href="https://open-vsx.org/extension/JayBeeDe/foss-mermaid" title="Get it on the Open VSX Registry"><img src="../.github/images/get-it-on-openvsx.png" alt="Get it on the Open VSX Registry" width="280" height="64" /></a>
</p>

## Presentation

### Why foss-mermaid

- **What you see is what you get.** Every change on the diagram updates the Mermaid code at once, and every change of the code redraws the diagram.
- **Drag and drop.** Drag shapes from the toolbar, drag from one node onto another to connect them (with the arrow the diagram type needs), double-click to edit labels, styles, colors, members or cardinalities. In a flowchart, the **+** shown on a node adds a connected one.
- **12 diagram types.** Flowcharts, sequence, class, state, entity-relationship diagrams, mindmaps, timelines and more: see [Supported diagrams](#supported-diagrams).
- **Plain text files.** A diagram stays standard Mermaid text: it diffs cleanly in Git, renders on GitHub and GitLab, and can be written or read by an AI assistant, with no proprietary format.
- **At home in VS Code.** The editor follows your color theme and your display language, saves and undoes as any other editor, lists syntax errors in the **Problems** tab, and works in [vscode.dev](https://vscode.dev) too.
- **Offline and private.** Mermaid 11.15.0 ships inside the extension: no network request, no telemetry, no account ([Privacy and internet access](#privacy-and-internet-access)).
- **Free, for real.** foss-mermaid is released under the [GPL-3.0](LICENSE), which keeps it and its forks open. It will never ask you for money: if it helps you, a star, a bug report, a translation or a pull request is the best thanks.

Questions? See the [FAQ](#faq).

### Screenshots

Each screenshot is shown twice, side by side: in a light theme on the left, in a dark high contrast theme with a custom accent color on the right.

#### Editing in a window

A double-click on a node opens its label, border and colors in a window over the diagram (`foss-mermaid.editLocation` set to `window`, the default). Here, a flowchart.

| Light | Dark |
| --- | --- |
| ![A flowchart node edited in a window](images/screenshot-flowchart-light.png) | ![A flowchart node edited in a window, in a dark high contrast theme](images/screenshot-flowchart-dark.png) |

#### Editing in the side bar

With `foss-mermaid.editLocation` set to `sideBar`, the selected node is edited in the **Mermaid Editor** section of the Explorer, under the files. Here, the same node of the flowchart, with the code opened below by **Show code**.

| Light | Dark |
| --- | --- |
| ![A flowchart node edited in the side bar, the Mermaid code below the diagram](images/screenshot-flowchart-sidebar-light.png) | ![A flowchart node edited in the side bar, the Mermaid code below the diagram, in a dark high contrast theme](images/screenshot-flowchart-sidebar-dark.png) |

#### Other diagrams

A mindmap, a state diagram, a class diagram and a timeline.

| Light | Dark |
| --- | --- |
| ![A mindmap, a state diagram, a class diagram and a timeline](images/screenshot-diagrams-light.png) | ![A mindmap, a state diagram, a class diagram and a timeline, in a dark high contrast theme](images/screenshot-diagrams-dark.png) |

## Quick start

### Installation

- In vscode: &nbsp;&nbsp;&nbsp;&nbsp;`ext install JayBeeDe.foss-mermaid`
- In the shell: &nbsp;`code --install-extension JayBeeDe.foss-mermaid` (`codium` for VSCodium)

Then click a `.mmd` or `.mermaid` file in the Explorer: it opens in the visual editor. Until the diagram is drawn, a spinner shows its name ("Loading Diagram flowchart.mmd..."), as does the status bar. For a new diagram, run **foss-mermaid: Open Visual Editor** from the Command Palette. Save with `Ctrl+S` (`Cmd+S` on macOS).

To see the raw text instead, right-click the tab and choose **Reopen Editor With...** > **Text Editor**.

### Supported diagrams

A file holds a single diagram, of one of the types below, chosen in the list of the toolbar. The icon is one of the toolbar's for that type.

Every type can be written as code, with the drawing updated as you type, and its toolbar adds ready-made elements. Flowcharts, class, state and entity-relationship diagrams, and to a lesser extent sequence diagrams and mindmaps, are also edited on the canvas: double-click an element to change it, press `Delete` to remove it. The elements of the other types are changed in the code (**Show code**).

| Icon | Type | What it is for | Advantages | Drawbacks |
| --- | --- | --- | --- | --- |
| <img src="images/diagram-flowchart.png" width="24" height="24" alt="Flowchart"> | **Flowchart** | Steps, decisions and the links between them (`flowchart` or `graph`). | The most complete on the canvas: 8 shapes, 4 kinds of arrows, groups, the **+** to add a connected node, labels, colors and borders of nodes and groups, style of the arrows. | Mermaid places the nodes itself: they cannot be moved by hand. Large diagrams get hard to read. |
| <img src="images/diagram-sequence.png" width="24" height="24" alt="Sequence"> | **Sequence** | Messages exchanged between people or systems, in order. | 5 kinds of messages drawn by dragging from one participant to another; participants renamed on the canvas; notes, loops, alternatives and parallel blocks added from the toolbar. | A new message goes at the end: its place and its text are changed in the code. No colors. |
| <img src="images/diagram-class.png" width="24" height="24" alt="Class"> | **Class** | Classes of a program, their members and relations. | Members edited as a list, with their visibility; 6 kinds of relations and 2 cardinalities drawn by dragging; colors and borders. | The label of a relation is edited in the code only. |
| <img src="images/diagram-state.png" width="24" height="24" alt="State"> | **State** | States of a system and what makes it go from one to another. | Transitions drawn by dragging, with their label; choices, composite states and notes; colors and borders of the states. | Of a transition, only the label can be edited. The states of a composite state are written in the code. |
| <img src="images/diagram-er.png" width="24" height="24" alt="Entity-relationship"> | **Entity-relationship** | Tables of a database and how they relate. | Attributes edited as a list, with their type and key (PK, FK, UK); 5 cardinalities drawn by dragging; colors and borders. | The comments of the attributes are written in the code. |
| <img src="images/diagram-gantt.png" width="24" height="24" alt="Gantt"> | **Gantt** | Tasks of a project on a calendar. | Sections, milestones, and tasks that are done, active, critical or start after another one, from the toolbar. | Dates and durations are typed in the code: the bars cannot be dragged or resized. |
| <img src="images/diagram-pie.png" width="24" height="24" alt="Pie chart"> | **Pie chart** | Shares of a whole. | The simplest of all: a title, and one line per slice. The percentages are calculated. | One set of values only; hard to read with many slices. |
| <img src="images/diagram-journey.png" width="24" height="24" alt="User journey"> | **User journey** | Steps a user goes through, each with a score. | Sections, scores shown as faces, one or several actors per step. | Scores go from 1 to 5, and are changed in the code. |
| <img src="images/diagram-mindmap.png" width="24" height="24" alt="Mindmap"> | **Mindmap** | Ideas branching out from a central one. | Labels edited on the canvas; 4 shapes; a short code, where the indentation makes the branches. | Topics cannot be connected or moved by dragging, nor colored one by one from the editor: a new one goes at the end, and is placed by its indentation in the code. |
| <img src="images/diagram-gitgraph.png" width="24" height="24" alt="Git graph"> | **Git graph** | Commits, branches and merges of a Git repository. | Commits (with an id or a tag), branches, checkouts and merges from the toolbar. | Written by hand: it does not read a real repository. The order of the lines matters, and is changed in the code. |
| <img src="images/diagram-timeline.png" width="24" height="24" alt="Timeline"> | **Timeline** | Events by date or period. | Sections, and several events for one period; colored on its own. | The periods are plain text: they are evenly spaced, whatever the time between them. |
| <img src="images/diagram-quadrant.png" width="24" height="24" alt="Quadrant"> | **Quadrant** | Items placed along two axes, such as effort and impact. | Names for the axes and the four quadrants, points added from the toolbar. | Points are placed by typing their coordinates, from 0 to 1: they cannot be dragged. |

Only `.mmd` and `.mermaid` files are opened: a Mermaid block in a Markdown file is not supported.

### Saving and exporting

Save with the toolbar's Save icon or `Cmd/Ctrl+S`:

- Diagram opened from a file → overwrites that file.
- New diagram → VS Code asks where to save it, then the tab becomes that file.

The **Save as PNG** and **Save as SVG** icons in the canvas toolbar export the diagram via VS Code's native save dialog. Default filenames combine the source file's basename with the diagram title (e.g. `login-Auth-Flow.svg`).

### Configuration

All settings are under `foss-mermaid.` in VS Code's Settings editor (search for "foss-mermaid").

| Setting | What it does |
| --- | --- |
| `foss-mermaid.editLocation` | Where to edit a node, relationship or subgraph: `window` (default) opens a window over the diagram, `sideBar` uses the **Mermaid Editor** section of the side bar. The side bar icon next to **Show code** in the toolbar switches between them. |
| `foss-mermaid.colorPalette` | The colors offered under **Palette** when editing the fill or border color of an element, as `#rgb` or `#rrggbb`. Up to 10 colors: only the first 10 are shown. An empty list hides the palette. |

```json
"foss-mermaid.colorPalette": ["#cfe3ff", "#1a73e8", "#34a853", "#ef5350"]
```

The pencil button next to **Palette** opens the color setting. Changes to these settings apply right away.

With `sideBar`, click an item of the diagram to select it: its fields show in the section, which is empty when nothing is selected. Colors and lists apply as you change them, a text when you leave its field or press `Cmd/Ctrl+Enter`. Undo from the diagram.

### Keyboard shortcuts

On macOS, `Cmd` replaces `Ctrl`.

| Shortcut | Action |
| --- | --- |
| `Ctrl+S` | Save |
| `Ctrl+Z` | Undo |
| `Ctrl+Y`, `Ctrl+Shift+Z` | Redo |
| `F2` | Rename the selected item |
| `Delete`, `Backspace` | Delete the hovered node or edge |
| `Ctrl+Enter` | In a label field: apply |
| `Escape` | Close the edit window or menu, cancel a renaming |
| `Space`+drag | Move the diagram |
| `Ctrl`+wheel | Zoom |
| `Ctrl+0` | Reset the zoom |

### Languages

The interface follows the VS Code display language (**Configure Display Language** in the Command Palette):

| Language | Name in the language | Used for the VS Code locales |
| --- | --- | --- |
| English | English | `en`, every other locale without a translation |
| Chinese | 中文 | `zh-cn`, `zh-tw` (simplified characters for both) |
| French | Français | `fr` |
| German | Deutsch | `de` |
| Japanese | 日本語 | `ja` |
| Portuguese | Português | `pt-br`, `pt-pt` |
| Russian | Русский | `ru` |
| Spanish | Español | `es` |

What is written in a diagram stays in English: the example of each diagram type, and the text of the shapes added from the palette. So do the details of a syntax error, shown when hovering **Show error in code**, which come from Mermaid.

### Privacy and internet access

foss-mermaid has no telemetry, no analytics and no account, and makes no network request: Mermaid is bundled, and the diagrams are drawn on your machine. The page of the editor is not allowed to load anything from the internet, so a remote image in a diagram is not shown.

The only link out is the toolbar's documentation button, which opens Mermaid's website in your browser when you click it. VS Code itself has its own telemetry, set by `telemetry.telemetryLevel` in its settings; it does not depend on foss-mermaid.

## Development Guide

### Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [VS Code](https://code.visualstudio.com/) 1.74+

### Getting started

```bash
git clone https://github.com/JayBeeDe/vscode_extensions.git
cd vscode_extensions/fm
npm install
```

### Development

**Desktop extension**: builds, then opens a VS Code window (an Extension Development Host) with the extension loaded, on the folder you ran it from. Sample diagrams are in [`test/`](test/README.md).

```bash
npm run desktop
```

**Web extension**: builds, then opens VS Code for the Web in a browser with the extension loaded, on the folder you ran it from.

```bash
npm run web
```

Both run the same `out/extension.js`: the code outside `src/webview/` cannot use Node.js modules, and reads files with `vscode.workspace.fs`.

`npm run lint` checks the types. `npm run screenshots` takes this README's screenshots again, as listed in [`skills/screenshots.json`](skills/screenshots.json), with the repository's `screenshots` skill ([`.claude/skills/screenshots/`](../.claude/skills/screenshots/SKILL.md)); `-- --update` replaces those that changed. Their dark theme is the repository's `cacdhc` extension: build it first.

### Build & package

```bash
npm run build    # production build
npm run package  # npm install, then create .vsix
```

### Translations

Every user-visible text of the extension lives in [`i18n/`](i18n/), one JSON file per language, named after its code without region (`pt.json` for every Portuguese). `en.json` is complete, the others hold what they translate: a missing text shows English. The extension and its pages import these files through [`src/i18n/index.ts`](src/i18n/index.ts).

| Section | Used by | Placeholders filled by |
| --- | --- | --- |
| `host` | the extension host: notifications, export dialog | `i18n('export.done', { file })` in `src/service/i18n.ts` |
| `page` | the diagram editor and the side bar section: toolbar, palette, menus, edit window | `$t('status.removed', { name })` in `src/webview/i18n.ts`; in the HTML, a text is a `{{toolbar.save}}`, put there by `src/provider/webviewPage.ts` |
| `syntax` | the syntax errors, in the **Problems** tab and on the canvas | `translate('syntax.unexpected', { text })` in `src/common/syntaxErrors.ts` |
| `manifest` | `package.json`: command title, view name, settings descriptions | none: each text is a `%key%` in `package.json`, read by VS Code from `package.nls*.json`, which `npm run build` generates (never edited) |

A new text goes in `en.json` and in every other language, with the same `{placeholders}` as in English.

#### Adding a language

1. Create `i18n/<language>.json`, named after the language code without region (`it`, `pl`...), with the texts you translate.
2. Import it in [`src/i18n/index.ts`](src/i18n/index.ts), in `LANGUAGES`.
3. If VS Code names it with a region only (as `pt-br`, `zh-cn`), add those names to `NLS_REGIONS` in the `translations` skill's [`translations.mjs`](../.claude/skills/translations/scripts/translations.mjs), for the manifest.

#### Checks

`npm run i18n:check` runs the check of the repository's `translations` skill ([`.claude/skills/translations/`](../.claude/skills/translations/SKILL.md)), configured by [`skills/translations.json`](skills/translations.json): it checks the files, the keys and the placeholders against English, lists the translations each language is missing (with their English text) and prints the coverage of each language. It also checks the keys the code uses (`usage` in `skills/translations.json`: each one exists in English, each English key is used), the `%key%` strings of `package.json` against the `manifest` section, and looks for hard-coded texts in the code and the HTML of the pages (`hardCoded`); `-- --verbose` lists these warnings. Errors make it fail, missing translations don't.

A text that is the same as in English in a language (`Gantt` in German) is left out of its file and listed under that language in `exclude`, in `skills/translations.json`, else the check reports it as missing. A line with `i18n-ignore` is skipped by the hard-coded text scan.

The scan looks for common patterns only (`title =`, `showErrorMessage('...')`, the attributes and labels of the HTML). It misses a text passed through a variable: review new text there by hand. What is written in a diagram, its examples and the elements added from the toolbar, stays in English on purpose.

#### The manifest

VS Code reads `package.json` before the extension starts, so its texts can't go through `src/i18n/index.ts`: each one is written there as a `%key%` (`"title": "%commands.open%"`), its text in the `manifest` section of the language files (`manifest.commands.open`). `npm run build` first writes the `package.nls*.json` files VS Code reads from that section (`translations.mjs --nls`, the `translations` skill's script): generated, git-ignored and packaged, never edited.

A new command or setting takes a `%key%` and its English text in `manifest`, named after its identifier: `commands.<command>`, `views.<view>`, and `settings.<setting>.description` (or `markdownDescription`), with `settings.<setting>.enum.<value>` for the descriptions of its values and `settings.<setting>.labels.<value>` for their names.

## FAQ

### How do I open and edit a Mermaid file in VS Code?

[Install foss-mermaid](#installation), then click the `.mmd` or `.mermaid` file in the Explorer: it opens as a diagram you can edit with the mouse. **Show code** shows its text below.

### Can I still write the code by hand?

Yes. **Show code** (`</>`) opens the file in VS Code's own text editor under the diagram, both in sync, with the same undo history.

### Does it edit the Mermaid blocks of Markdown files?

No, only `.mmd` and `.mermaid` files. To see such blocks drawn in a WYSIWYG Markdown editor, see [foss-office](../fo/README.md), from the same repository.

### Does it work offline?

Yes, entirely: see [Privacy and internet access](#privacy-and-internet-access).

### Does it work in VSCodium and vscode.dev?

Yes. It is published on the [Open VSX Registry](https://open-vsx.org/extension/JayBeeDe/foss-mermaid), which VSCodium uses, as well as on the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=JayBeeDe.foss-mermaid), and it does in [vscode.dev](https://vscode.dev) everything it does on the desktop.

### How is it related to Mermaid NG — Visual Editor (`NGPowerToys.mermaid-visual-editor`)?

foss-mermaid started as a fork of [Mermaid NG — Visual Editor](https://github.com/NextGenPowerToys/mermaid-visual-editor) (MIT) and is developed on its own, under the GPL-3.0-or-later. What it draws and edits is listed in [Supported diagrams](#supported-diagrams).

### Is it really free?

Yes: no paid tier, no account, no "pro" version. Its license, the [GPL-3.0](LICENSE), keeps it and its forks open source.

## Credits

- Original extension: [Mermaid NG — Visual Editor](https://github.com/NextGenPowerToys/mermaid-visual-editor) by NGPowerToys (MIT)
- Diagrams: [Mermaid](https://github.com/mermaid-js/mermaid) 11.15.0, © 2014–2022 Knut Sveidqvist (MIT), bundled
- Some toolbar icons: [Ant Design Icons](https://github.com/ant-design/ant-design-icons), © 2018-present Ant UED (MIT)

The full text of their licenses is in [LICENSE](LICENSE).

## License

foss-mermaid is free software, released under the [GNU General Public License v3.0 or later](LICENSE) (`GPL-3.0-or-later`).

foss-mermaid started as a fork of [Mermaid NG — Visual Editor](https://github.com/NextGenPowerToys/mermaid-visual-editor) by NGPowerToys, released under the MIT License, and is developed on its own. The code that comes from it keeps its original copyright notice, in [LICENSE](LICENSE).
