# Mermaid Samples

One [Mermaid](https://mermaid.js.org/) diagram per type, written by hand, for trying Mermaid editors and
previewers by hand: each `.mmd` file opens on its own, and [`Showcase.md`](Showcase.md) holds them all as
`mermaid` blocks, for the editors that work inside Markdown (foss-office's Markdown editor included).
Keep `Showcase.md` in step with the `.mmd` files when changing one.

In foss-office's Markdown editor, `Alt+click` (`Option+click` on a Mac) on the toolbar's **Mermaid diagram**
button opens a file dialog: each `.mmd` file here is inserted at the caret as a `mermaid` block, its text
unchanged, and drawn. A file that is not a diagram (a `.mmd` holding plain text, or binary) is refused with
an error message, and nothing is inserted.

| File            | Diagram                | What it shows |
| --------------- | ---------------------- | ------------- |
| `flowchart.mmd` | Flowchart              | A front matter title, node shapes (stadium, decision, parallelogram, database), labelled and dotted links, a subgraph with its own direction, a class with a style |
| `sequence.mmd`  | Sequence               | An actor, aliases, numbered messages, activation, a note, `alt`/`else` and `loop` blocks, an async message |
| `class.mmd`     | Class                  | An abstract class, attributes and methods with visibility, inheritance, composition, association with cardinalities, a dependency |
| `state.mmd`     | State                  | Start and end states, a composite state, a note |
| `er.mmd`        | Entity relationship    | Every cardinality, attributes with types, keys and a comment |
| `gantt.mmd`     | Gantt                  | Sections, `done`/`active`/`crit` tasks, `after` dependencies, a milestone, weekends excluded |
| `mindmap.mmd`   | Mindmap                | A round root and three levels of branches |
| `pie.mmd`       | Pie                    | A title and values shown in the legend |
| `journey.mmd`   | User journey           | Sections, scores and actors |
| `gitgraph.mmd`  | Git graph              | A branch, commits with ids, a merge with a tag |
| `timeline.mmd`  | Timeline               | Periods with one or more events |
| `quadrant.mmd`  | Quadrant chart         | Axis labels, the four quadrants named, points |
| `xychart.mmd`   | XY chart               | A bar and a line series, axis range |
| `sankey.mmd`    | Sankey                 | Flows over two levels |

All of them render with Mermaid 11.17. Visual (drag and drop) editors mostly handle only the first few
types (flowchart, sequence, class, state, entity relationship): the others are there to check how an
editor deals with a type it cannot edit visually (text editing, a preview, or an error).
