# Inline Code Wrap

Inline code too wide for its line is split over several lines. In WYSIWYG mode, as in IR mode, its first line must start with its first letters: never a line holding only the code's empty background.

The long column on the right leaves the "VS Code API" column too narrow for its codes:

| VS Code API                                 | What to check                                                                                                                                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `registerCustomEditorProvider`              | A code alone in its cell: split over several lines, the first one starting with "register". This column is long on purpose, so that the "VS Code API" column stays narrow even in a wide window. |
| `onDidChangeActiveColorTheme`               | Same, another one.                                                                                                                                                                               |
| see `createTextEditorDecorationType`        | Text before the code: no empty code background at the end of the line holding "see".                                                                                                             |
| `code --install-extension foss-office.vsix` | Words in the code: split between its words, as in IR mode.                                                                                                                                       |

In a paragraph, a code that does not fit at the end of a line goes to the next line whole, leaving no empty code background behind: narrow the window until `registerCustomEditorProviderForMarkdownFiles` moves, then `onDidChangeTextDocumentRefreshTheWebview` does.

Save, in each mode: every code is saved as written, with no invisible character added (the editor may re-pad the table).
