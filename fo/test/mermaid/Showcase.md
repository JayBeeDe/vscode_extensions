# Mermaid Showcase

Every diagram type of this folder, as `mermaid` blocks in Markdown: for the editors that work inside
Markdown files rather than on `.mmd` files.

## Flowchart

```mermaid
---
title: Opening a file
---
flowchart LR
    open([Open a file]) --> format{Office format?}
    format -->|Yes| viewer[foss-office viewer]
    format -->|No| vscode[VS Code text editor]
    viewer --> edit[/Edit/]
    edit --> save[(Save to disk)]
    vscode -.->|Reopen With...| viewer

    subgraph Viewers
        direction TB
        md[Markdown]
        docx[Word]
        xlsx[Spreadsheet]
        pdf[PDF]
    end
    viewer --> Viewers

    classDef accent fill:#f9d71c,stroke:#333,color:#000
    class viewer accent
```

## Sequence

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant VSC as VS Code
    participant Ext as Extension host
    participant Web as Webview

    User->>VSC: Open Sample.docx
    VSC->>Ext: resolveCustomEditor()
    activate Ext
    Ext->>Web: Post the file bytes
    deactivate Ext
    Web-->>User: Rendered document
    User->>Web: Type some text
    Web->>Ext: Edit event
    Note over Ext,Web: The document is now dirty
    alt Ctrl+S
        Ext->>VSC: Write the file
    else Close without saving
        VSC-->>User: Ask to save
    end
    loop Every change
        Web-)Ext: Update the outline
    end
```

## Class

```mermaid
classDiagram
    direction LR
    class Viewer {
        <<abstract>>
        +String viewType
        +open(uri) Document
        +save() void
    }
    class MarkdownViewer {
        +String theme
        +toggleSource() void
    }
    class SpreadsheetViewer {
        -int activeSheet
        +addSheet(name) Sheet
    }
    class Document {
        +Uri uri
        +bool dirty
    }
    class Sheet {
        +String name
        +int rows
    }
    Viewer <|-- MarkdownViewer
    Viewer <|-- SpreadsheetViewer
    Viewer "1" --> "*" Document : opens
    SpreadsheetViewer *-- "1..*" Sheet
    Document ..> Viewer : notifies
```

## State

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Loading : open
    Loading --> Ready : loaded
    Loading --> Error : failed
    Error --> [*]

    state Ready {
        [*] --> Clean
        Clean --> Dirty : edit
        Dirty --> Saving : save
        Saving --> Clean : written
        Saving --> Dirty : write failed
    }

    Ready --> Closed : close
    note right of Ready
        The tab title shows a dot
        while the document is dirty
    end note
```

## Entity Relationship

```mermaid
erDiagram
    WORKBOOK ||--|{ SHEET : contains
    SHEET ||--o{ ROW : has
    ROW ||--|{ CELL : has
    CELL }o--o| FORMAT : uses
    CELL |o--o| NOTE : "may carry"

    WORKBOOK {
        string fileName PK
        string format "xlsx, xls, ods, csv"
        date modified
    }
    SHEET {
        string name PK
        int position
        string tabColor
    }
    CELL {
        string address PK
        string value
        string formula
    }
    FORMAT {
        int id PK
        string numberFormat
        bool bold
    }
```

## Gantt

```mermaid
gantt
    title Release plan
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    excludes weekends

    section Design
        Specification       :done,    spec, 2026-01-05, 5d
        Mock-ups            :done,    mock, after spec, 4d
    section Build
        Viewer              :active,  view, after mock, 10d
        Translations        :         i18n, after view, 3d
    section Release
        Tests               :crit,    test, after i18n, 4d
        Publish             :milestone, pub, after test, 0d
```

## Mindmap

```mermaid
mindmap
  root((foss-office))
    Documents
      Markdown
        Callouts
        Math
      Word
      PDF
    Data
      Spreadsheet
        CSV
        xlsx
      Parquet
    Slides
      Presentation
      Timer
    Other
      eBook
      xMind
```

## Pie

```mermaid
pie showData
    title Files opened this week
    "Markdown" : 42
    "Spreadsheet" : 23
    "Word" : 15
    "PDF" : 12
    "Other" : 8
```

## Journey

```mermaid
journey
    title Editing a report
    section Open
        Find the file: 4: User
        Open it in the viewer: 5: User, VS Code
    section Edit
        Write the text: 4: User
        Insert a table: 3: User
        Fix the layout: 2: User
    section Share
        Save: 5: User
        Export to PDF: 3: User, VS Code
```

## Git Graph

```mermaid
gitGraph
    commit id: "init"
    commit id: "viewer"
    branch feature
    checkout feature
    commit id: "add sheet"
    commit id: "fix style"
    checkout main
    commit id: "docs"
    merge feature tag: "v1.0"
    commit id: "release"
```

## Timeline

```mermaid
timeline
    title History of the extension
    2024 : First Markdown viewer
    2025 : Word documents
         : Spreadsheets
    2026 : Presentations
         : PDF and eBooks
         : xMind maps
```

## Quadrant

```mermaid
quadrantChart
    title Features by effort and value
    x-axis Low effort --> High effort
    y-axis Low value --> High value
    quadrant-1 Plan
    quadrant-2 Do now
    quadrant-3 Skip
    quadrant-4 Reconsider
    Find bar: [0.25, 0.8]
    Callouts: [0.3, 0.6]
    PDF editing: [0.85, 0.7]
    Custom fonts: [0.6, 0.2]
    Themes: [0.15, 0.35]
```

## XY Chart

```mermaid
xychart-beta
    title "Monthly installs"
    x-axis [Jan, Feb, Mar, Apr, May, Jun]
    y-axis "Installs" 0 --> 1200
    bar [300, 420, 560, 610, 880, 1050]
    line [300, 420, 560, 610, 880, 1050]
```

## Sankey

```mermaid
sankey-beta

Files,Markdown,42
Files,Office,50
Files,Other,8
Office,Word,15
Office,Spreadsheet,23
Office,PDF,12
```
