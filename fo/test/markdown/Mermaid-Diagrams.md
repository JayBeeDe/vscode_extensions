# Mermaid Diagrams

One Mermaid diagram per type. In both edit modes (WYSIWYG and IR), check that each one is drawn, with no render error, then save: every `mermaid` block must stay exactly as written.

## Flowchart

```mermaid
flowchart TD
    Open([Open a file]) --> Format{Office format?}
    Format -- yes --> Viewer[foss-office viewer]
    Format -- no  --> Editor[VS Code editor]
    Editor -- Reopen With --> Format
    Viewer --> Edit[Edit]
    Viewer --> Export[Export to PDF]
    Edit --> Save([Save])
```

## Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant V as VS Code
    participant E as Extension
    participant W as Webview

    U->>V: Open Sample.docx
    V->>E: resolveCustomEditor()
    E->>W: Post the file bytes
    W-->>E: Ready
    E-->>V: Editor registered
    V-->>U: Document shown + outline
```

## Class Diagram

```mermaid
classDiagram
    class Viewer {
      +String viewType
      +int openFiles
      +open() void
    }
    class MarkdownViewer {
      +String theme
      +exportPdf() void
    }
    class SpreadsheetViewer {
      +bool readOnly
      +addSheet() void
    }
    Viewer <|-- MarkdownViewer
    Viewer <|-- SpreadsheetViewer
```

## State Diagram

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Loading : open()
    Loading --> Ready : loaded
    Loading --> Error : unreadable / missing
    Ready --> Closed : close
    Error --> Loading : retry
    Error --> [*] : give up
```

## Entity Relationship Diagram

```mermaid
erDiagram
    WORKBOOK ||--o{ SHEET : contains
    SHEET ||--|{ CELL : has
    FORMAT ||--o{ CELL : "applied to"
    WORKBOOK {
      string id PK
      string fileName
      datetime modifiedAt
    }
    SHEET {
      string id PK
      string workbookId FK
      string name
    }
    CELL {
      string sheetId FK
      string formatId FK
      string value
    }
    FORMAT {
      string id PK
      string numberFormat
      decimal fontSize
    }
```

## Gantt Chart

```mermaid
gantt
    title Release plan
    dateFormat  YYYY-MM-DD
    axisFormat  %b %d

    section Design
    Specification     :done,    des1, 2026-05-01, 5d
    Mock-ups          :active,  des2, after des1, 7d

    section Build
    Viewer            :         view1, after des2, 10d
    Translations      :         i18n1, after des2, 8d
    Integration       :         int1,  after view1, 5d

    section Release
    Tests             :         test1, after int1, 4d
    Publish           :crit,    pub1,  after test1, 1d
```

## Pie Chart

```mermaid
pie title Files opened this week
    "Markdown"      : 35
    "Spreadsheet"   : 25
    "Document"      : 15
    "PDF / eBook"   : 15
    "Presentation"  : 10
```

## User Journey

```mermaid
journey
    title Editing a report
    section Open
      Find the file         : 5: User
      Click "Reopen With"   : 4: User
      Choose the viewer     : 3: User, VS Code
    section Edit
      Fix the layout        : 2: User
      Write the text        : 4: User, foss-office
      Export to PDF         : 3: User, foss-office
```

## Mindmap

```mermaid
mindmap
  root((foss-office))
    Documents
      Markdown
      Word
      PDF
      eBook
      xMind
    Data
      Spreadsheet
      Parquet
      CSV & TSV
      Schema
    Slides
      Presentation
      Slide show
      Speaker notes
```

## Git Graph

```mermaid
gitGraph
    commit id: "init"
    commit id: "add readme"
    branch feature
    checkout feature
    commit id: "add viewer"
    commit id: "add outline"
    checkout main
    merge feature
    commit id: "release 1.0"
    branch hotfix
    checkout hotfix
    commit id: "fix save"
    checkout main
    merge hotfix
```

## Timeline

```mermaid
timeline
    title A week of releases
    2026-05-17 (1.0.0) : Markdown editor
                       : Callouts and math
                       : Mermaid diagrams
    2026-05-18 (1.1.0) : Spreadsheets
                       : CSV encodings
    2026-05-19 (1.2.0) : Word documents
                       : Presentations
    2026-05-20 (1.3.0) : PDF and eBooks
                       : Navigation section
    2026-05-21 (1.4.0) : xMind maps
```

## Quadrant Chart

```mermaid
quadrantChart
    title Features by effort and value
    x-axis Low effort --> High effort
    y-axis Low value --> High value
    quadrant-1 Plan
    quadrant-2 Do now
    quadrant-3 Skip
    quadrant-4 Reconsider
    "PDF editing":      [0.7, 0.8]
    "Spelling fixes":   [0.1, 0.2]
    "Find bar":         [0.3, 0.7]
    "Custom fonts":     [0.6, 0.3]
    "Animated icon":    [0.5, 0.1]
```
