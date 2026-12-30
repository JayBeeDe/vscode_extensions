# Test Files

Sample diagrams for testing the editor by hand: run `npm run desktop` (or `npm run web`, in a browser) from this folder, open them in the window that shows up, and check what the tables below list. `git checkout mermaid` puts them back afterwards.

| Folder                 | Holds                            | Generated                                             |
| ---------------------- | -------------------------------- | ----------------------------------------------------- |
| [`mermaid/`](mermaid/) | One `.mmd` file per diagram type | No, written by hand ([its README](mermaid/README.md)) |

`mermaid/Showcase.md` holds the same diagrams in one Markdown file. foss-mermaid does not open Markdown: it shows in VS Code's text editor.

## Diagrams that can be edited on the canvas

Click an item to select it, double-click it to edit it, right-click it for its menu.

| File            | What to check                                                                                                                                                                                                                                                                                                   |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `flowchart.mmd` | 10 nodes, 6 links and a subgraph, each one selected, edited and renamed. Hovering a node shows the **+** button on its bottom border, which adds a connected node, as do the **Add a connected…** items of its menu. The title above the diagram stays when editing. Renaming **Edit** keeps its parallelogram. |
| `class.mmd`     | 5 classes and 4 relations. Renaming `Sheet` also renames it in the relation and in the return type of `addSheet`. A relation has no name: no **Rename** in its menu, and `F2` does nothing.                                                                                                                     |
| `state.mmd`     | States, the composite state `Ready` with its own states, and the transitions. Renaming `Ready` also renames it in its transitions and its note. Dragging from a start point to a state adds `[*] --> …`, inside `Ready` for the one of `Ready`; dragging from a state to the end point adds `… --> [*]`. Each transition opens under its own name, those of `[*]` and of `Ready` included, and only its line changes.                                                                                                                                                                 |
| `er.mmd`        | 6 entities and 5 relationships. Renaming `NOTE` also renames it in its relationship.                                                                                                                                                                                                                            |
| `mindmap.mmd`   | 18 topics. A topic only has a name: no colors, no **+** button, no links to edit. Deleting `Spreadsheet` also deletes `CSV` and `xlsx`; the root has no **Delete**.                                                                                                                                             |
| `sequence.mmd`  | 4 participants. Renaming **Extension host** only changes its `as` name: the messages and `Ext` stay. A message button of the palette, then a drag from a participant to another one, adds that message at the end; without a button, a plain message. **Deactivate** adds a plain reply when the sender is not active. |

## Diagrams edited as text

These open and draw without an error. Their items are not made to be edited on the canvas: use **Show code** in the toolbar, the drawing follows while typing.

| File                                                                                                  | What to check                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gantt.mmd`, `pie.mmd`, `journey.mmd`, `gitgraph.mmd`, `timeline.mmd`, `quadrant.mmd` | The type list of the toolbar shows the right type, and the palette the shapes of that type.                                                                     |
| `xychart.mmd`, `sankey.mmd`                                                                           | Types missing from the list of the toolbar: they are drawn, but the list and the palette stay on another type (Flowchart when the file is the first one shown). |

## Features

With `flowchart.mmd` open:

| Step                                                        | What to check                                                                                                                                                                                                                             |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Select an item, press `F2`, type a name, `Enter`            | The name is edited in place, over the item; `Shift+Enter` adds a line, `Escape` cancels, a click elsewhere applies. The same with **Rename** in the menu.                                                                                 |
| Click the side bar icon, right after **Show code**          | The **Mermaid Editor** section shows in the Explorer, with the fields of the selected item, and is empty when nothing is selected; no reload needed. A second click goes back to the windows, and `foss-mermaid.editLocation` follows.    |
| Edit a node, change its fill color                          | The colors of `foss-mermaid.colorPalette` under **Palette**, the ones of the diagram (`#f9d71c`) under **Recently used**. The pencil opens the setting; a change to it shows at once.                                                     |
| **Show code**, remove the `]` of `docx[Word]`               | The error symbol on the canvas; its **Show error in code** link selects the line below, `xlsx[Spreadsheet]`, where Mermaid notices it; that line is underlined and listed in the **Problems** tab. Putting the `]` back clears all of it. |
| `Ctrl+Z`, then `Ctrl+Y`                                     | Each edit is undone and redone in one step, the same history in the text editor.                                                                                                                                                          |
| **Save as SVG**, **Save as PNG**                            | The name offered is `flowchart-Opening-a-file`: the file name, then the title. For `class.mmd`, which has no title, it is `class`. The outline of the selected item is not in the image.                                                  |
| Change the color theme of VS Code, light and dark           | The toolbar, the menus, the windows and the side bar section follow it, and its accent color.                                                                                                                                             |
| **foss-mermaid: Open Visual Editor** in the command palette | A new, unsaved diagram; `Ctrl+S` asks where to save it.                                                                                                                                                                                   |
