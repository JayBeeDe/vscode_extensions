import type { PageKey } from '../i18n';

// Each diagram type: starter template + palette of building blocks with
// metadata about how the snippet should be appended to the code.
//
// kind: 'node' | 'edge' | 'block' | 'line'
//   node  - in flowcharts, can auto-connect to a node hovered during drop
//   edge  - tries to fill in source/target from context
//   block - multi-line wrapper (subgraph, alt, loop, ...)
//   line  - generic single line, just appended
//
// Items show only their PALETTE_ICONS drawing (`svg`), with the label as
// tooltip; the group title is just the accessible name of the group.
export const PALETTE_ICONS = {
  box:        '<rect x="3" y="6" width="18" height="12"/>',
  diamond:    '<path d="M12 3l9 9-9 9-9-9z"/>',
  rounded:    '<rect x="3" y="6" width="18" height="12" rx="3.5"/>',
  circle:     '<circle cx="12" cy="12" r="8.5"/>',
  stadium:    '<rect x="2" y="7" width="20" height="10" rx="5"/>',
  subroutine: '<path d="M3 6h18v12H3zM7 6v12M17 6v12"/>',
  database:   '<ellipse cx="12" cy="6" rx="7" ry="2.8"/><path d="M5 6v12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6"/>',
  hexagon:    '<path d="M7 5h10l4 7-4 7H7l-4-7z"/>',
  branch:     '<circle cx="5" cy="12" r="2.5"/><path d="M7.5 12H20M10 12c4 0 3-6 10-6M10 12c4 0 3 6 10 6"/>',
  cloud:      '<path d="M7 18.5a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.5A3.8 3.8 0 0 1 17.5 18.5z"/>',
  arrow:      '<path d="M3 12h18M15 6l6 6-6 6"/>',
  arrowLabel: '<path d="M1.5 12H5M15 12h7.5M18.5 8l4 4-4 4"/><rect x="5" y="8" width="10" height="8" rx="1.5"/>',
  arrowDash:  '<path d="M2 12h3M8.5 12h3M15 12h6M15 6l6 6-6 6"/>',
  arrowThick: '<path d="M3 12h17M14 6l6 6-6 6" stroke-width="3.6"/>',
  subgraph:   '<rect x="2.5" y="4" width="19" height="16" rx="1.5" stroke-dasharray="3 3.5"/><rect x="8" y="9" width="8" height="6"/>',
  participant: '<rect x="4" y="3" width="16" height="7"/><path d="M12 10v11" stroke-dasharray="3 3.5"/>',
  actor:      '<circle cx="12" cy="5" r="2.8"/><path d="M12 8v7.5M6 11h12M7.5 21l4.5-5.5 4.5 5.5"/>',
  msgSync:    '<path d="M3 4v16M21 4v16M3 12h10"/><path d="M13 8l5.5 4-5.5 4z" fill="currentColor"/>',
  msgReply:   '<path d="M3 4v16M21 4v16M20 12h-2M14.5 12h-3"/><path d="M11 8l-5.5 4 5.5 4z" fill="currentColor"/>',
  msgActivate: '<path d="M3 4v16M3 8h10M10 4.5L13.5 8 10 11.5"/><rect x="16" y="7" width="5" height="13"/>',
  msgDeactivate: '<path d="M3 4v16M13.5 16h-2M8.5 16H6M9 12.5L5.5 16 9 19.5"/><rect x="16" y="4" width="5" height="13"/>',
  msgAsync:   '<path d="M3 4v16M21 4v16M3 12h14.5M13 7.5l4.5 4.5-4.5 4.5"/>',
  note:       '<path d="M4 4h16v11l-5 5H4zM20 15h-5v5"/>',
  loop:       '<path d="M20 12a8 8 0 1 1-2.3-5.6L20 8.5M20 4v4.5h-4.5"/>',
  alt:        '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 12h18" stroke-dasharray="3 3.5"/>',
  opt:        '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M9.7 9.8a2.4 2.4 0 1 1 3.5 2.1c-.8.4-1.2.8-1.2 1.6M12 16.4v.1"/>',
  par:        '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M8.5 7.5v8M6.3 13.5l2.2 2.3 2.2-2.3M15.5 7.5v8M13.3 13.5l2.2 2.3 2.2-2.3"/>',
  classBlock: '<path d="M4 3h16v18H4zM4 8.5h16M4 14.5h16"/>',
  classEmpty: '<path d="M4 5h16v14H4zM4 10.5h16"/>',
  inherit:    '<path d="M2.5 12l7.5-5v10zM10 12h11.5"/>',
  compose:    '<path d="M2 12l5-4 5 4-5 4z" fill="currentColor"/><path d="M12 12h10"/>',
  aggregate:  '<path d="M2 12l5-4 5 4-5 4zM12 12h10"/>',
  realize:    '<path d="M2.5 12l7.5-5v10zM13 12h2.5M19 12h2.5"/>',
  oneToMany:  '<path d="M4 5.5L6 4v7M18 4v7M15 5.8l6 3.4M21 5.8l-6 3.4M3 17h18M17.5 13.5L21 17l-3.5 3.5"/>',
  oneToOne:   '<path d="M4 5.5L6 4v7M16.5 5.5l2-1.5v7M3 17h18M17.5 13.5L21 17l-3.5 3.5"/>',
  composite:  '<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M2.5 9h19"/><rect x="8" y="12" width="8" height="5" rx="1.5"/>',
  stateStart: '<circle cx="5.5" cy="12" r="3.5" fill="currentColor"/><path d="M12 12h9.5M17 7.5l4.5 4.5-4.5 4.5"/>',
  stateEnd:   '<path d="M2 12h9M7 8l4 4-4 4"/><circle cx="18" cy="12" r="4"/><circle cx="18" cy="12" r="1" fill="currentColor"/>',
  entity:     '<path d="M3 4h18v16H3zM3 9h18M3 14.5h18M10 9v11"/>',
  erOneMany:  '<path d="M2 12h9M4 8v8M7.5 8v8M15.5 12H22M22 7l-6 5 6 5"/><circle cx="13.2" cy="12" r="2.2"/>',
  erOneOne:   '<path d="M2 12h20M4.5 8v8M8 8v8M16 8v8M19.5 8v8"/>',
  erManyMany: '<path d="M2 7l4.5 5L2 17M2 12h4.5M22 7l-4.5 5 4.5 5M22 12h-4.5M11 12h2"/><circle cx="8.8" cy="12" r="2.2"/><circle cx="15.2" cy="12" r="2.2"/>',
  erZeroOne:  '<path d="M2 12h4.5M4 8v8M11 12h11M16 8v8M19.5 8v8"/><circle cx="8.8" cy="12" r="2.2"/>',
  erOneOrMany: '<path d="M2 12h20M4 8v8M7.5 8v8M13 8v8M22 7l-6 5 6 5"/>',
  title:      '<path d="M5 8V5h14v3M12 5v14M9 19h6"/>',
  calendar:   '<path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4"/>',
  section:    '<rect x="3" y="4" width="18" height="6" fill="currentColor"/><path d="M3 15h18M3 20h12"/>',
  task:       '<path d="M3 4v16"/><rect x="6.5" y="8.5" width="14.5" height="7" rx="1"/>',
  taskAfter:  '<rect x="2.5" y="4" width="10" height="6" rx="1"/><rect x="12" y="14" width="9.5" height="6" rx="1"/><path d="M5.5 10v7H9M7 14.8L9.2 17 7 19.2"/>',
  milestone:  '<path d="M12 5l7 7-7 7-7-7z" fill="currentColor"/>',
  critical:   '<path d="M12 4l9.5 16h-19zM12 10v4.5M12 17.2v.1"/>',
  done:       '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 12l3 3 5-6"/>',
  active:     '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z" fill="currentColor"/>',
  slice:      '<path d="M10.5 13.5V5a8.5 8.5 0 1 0 8.5 8.5z"/><path d="M14.5 2.5v7h7a7 7 0 0 0-7-7z" fill="currentColor"/>',
  smiley:     '<circle cx="12" cy="12" r="9"/><path d="M8 14c1 1.8 2.3 2.6 4 2.6s3-.8 4-2.6M9 9.2v.1M15 9.2v.1"/>',
  people:     '<circle cx="9" cy="8" r="3.3"/><path d="M2.5 20c0-4 2.6-6 6.5-6s6.5 2 6.5 6M16 4.9a3.3 3.3 0 0 1 0 6.2M18 14.4c2.2.8 3.5 2.7 3.5 5.6"/>',
  commit:     '<circle cx="12" cy="12" r="4"/><path d="M2 12h6M16 12h6"/>',
  commitId:   '<circle cx="12" cy="7" r="3.5"/><path d="M2 7h6.5M15.5 7H22M5 15.5h14M8 20h8"/>',
  tag:        '<path d="M3.5 3.5h8l9 9-8 8-9-9z"/><circle cx="8" cy="8" r="1" fill="currentColor"/>',
  gitBranch:  '<circle cx="6" cy="5" r="2.3"/><circle cx="6" cy="19" r="2.3"/><circle cx="18" cy="7" r="2.3"/><path d="M6 7.3v9.4M18 9.3c0 4.5-5 4.7-9 5.7-1.5.4-2.5 1-3 1.7"/>',
  checkout:   '<path d="M4 8h16M16 4l4 4-4 4M20 16H4M8 12l-4 4 4 4"/>',
  gitMerge:   '<circle cx="6" cy="5" r="2.3"/><circle cx="6" cy="19" r="2.3"/><circle cx="18" cy="14" r="2.3"/><path d="M6 7.3v9.4M6 7.3c.5 4.2 4 6.7 9.7 6.7"/>',
  event:      '<path d="M2 6h20M12 8.5v5"/><circle cx="12" cy="6" r="2.5" fill="currentColor"/><rect x="5" y="13.5" width="14" height="7" rx="1"/>',
  xAxis:      '<path d="M3 18h18M17.5 14.5L21 18l-3.5 3.5M9 4l6 8M15 4l-6 8"/>',
  yAxis:      '<path d="M6 21V3M2.5 6.5L6 3l3.5 3.5M13 9l3.5 5M20 9l-5.5 9"/>',
  quadrant:   '<path d="M3 3h18v18H3zM12 3v18M3 12h18"/><path d="M12 3h9v9h-9z" fill="currentColor"/>',
  point:      '<path d="M4 3v17h17"/><circle cx="13" cy="10.5" r="2.3" fill="currentColor"/>',
};

interface PaletteItem {
  label: PageKey;
  kind: 'node' | 'line' | 'block';
  text?: string;        // of a node: what is written in the diagram, in English like the snippets
  shape?: string[];
  snippet?: string;
  connector?: boolean;
  svg: string;
}
interface DiagramType {
  starter: string;
  groups: { title: PageKey, items: PaletteItem[] }[];
}
export const DIAGRAM_TYPES: Record<string, DiagramType> = {
  flowchart: {
    starter:
`flowchart TD
    A[Start] --> B{Is it working?}
    B -->|Yes| C[Ship it]
    B -->|No| D[Debug]
    D --> B`,
    groups: [
      { title: 'palette.groups.nodes', items: [
        { label: 'palette.items.processBox', kind: 'node', text: 'Process box', shape: ['[', ']'],   svg: 'box' },
        { label: 'palette.items.decision', kind: 'node', text: 'Decision', shape: ['{', '}'],   svg: 'diamond' },
        { label: 'palette.items.rounded', kind: 'node', text: 'Rounded', shape: ['(', ')'],   svg: 'rounded' },
        { label: 'palette.items.circle', kind: 'node', text: 'Circle', shape: ['((', '))'], svg: 'circle' },
        { label: 'palette.items.stadium', kind: 'node', text: 'Stadium', shape: ['([', '])'], svg: 'stadium' },
        { label: 'palette.items.subroutine', kind: 'node', text: 'Subroutine', shape: ['[[', ']]'], svg: 'subroutine' },
        { label: 'palette.items.database', kind: 'node', text: 'Database', shape: ['[(', ')]'], svg: 'database' },
        { label: 'palette.items.hexagon', kind: 'node', text: 'Hexagon', shape: ['{{', '}}'], svg: 'hexagon' },
      ]},
      { title: 'palette.groups.edges', items: [
        { label: 'palette.items.arrow', kind: 'line', connector: true, snippet: 'A --> B',           svg: 'arrow' },
        { label: 'palette.items.labeledArrow', kind: 'line', connector: true, snippet: 'A -->|label| B',    svg: 'arrowLabel' },
        { label: 'palette.items.dashed', kind: 'line', connector: true, snippet: 'A -.-> B',          svg: 'arrowDash' },
        { label: 'palette.items.thick', kind: 'line', connector: true, snippet: 'A ==> B',           svg: 'arrowThick' },
      ]},
      { title: 'palette.groups.containers', items: [
        { label: 'palette.items.subgraph', kind: 'block', snippet: 'subgraph SG[Group]\n    n1[Item]\nend', svg: 'subgraph' },
      ]},
    ],
  },

  sequence: {
    starter:
`sequenceDiagram
    actor User
    participant API
    participant DB
    User->>API: GET /items
    API->>+DB: query
    DB-->>-API: rows
    API-->>User: 200 OK`,
    groups: [
      { title: 'palette.groups.actors', items: [
        { label: 'palette.items.participant', kind: 'line', snippet: 'participant A',     svg: 'participant' },
        { label: 'palette.items.actor', kind: 'line', snippet: 'actor User',        svg: 'actor' },
      ]},
      { title: 'palette.groups.messages', items: [
        { label: 'palette.items.messageSync', kind: 'line', connector: true, snippet: 'A->>B: message',    svg: 'msgSync' },
        { label: 'palette.items.replyDashed', kind: 'line', connector: true, snippet: 'B-->>A: reply',     svg: 'msgReply' },
        { label: 'palette.items.activate', kind: 'line', connector: true, snippet: 'A->>+B: request',   svg: 'msgActivate' },
        { label: 'palette.items.deactivate', kind: 'line', connector: true, snippet: 'B-->>-A: response', svg: 'msgDeactivate' },
        { label: 'palette.items.async', kind: 'line', connector: true, snippet: 'A-)B: async',       svg: 'msgAsync' },
      ]},
      { title: 'palette.groups.blocks', items: [
        { label: 'palette.items.note', kind: 'line',  snippet: 'Note over A,B: note here',                   svg: 'note' },
        { label: 'palette.items.loop', kind: 'block', snippet: 'loop every minute\n    \nend',              svg: 'loop' },
        { label: 'palette.items.altElse', kind: 'block', snippet: 'alt success\n    \nelse failure\n    \nend', svg: 'alt' },
        { label: 'palette.items.opt', kind: 'block', snippet: 'opt if condition\n    \nend',               svg: 'opt' },
        { label: 'palette.items.parallel', kind: 'block', snippet: 'par task one\n    \nand task two\n    \nend', svg: 'par' },
      ]},
    ],
  },

  class: {
    starter:
`classDiagram
    class Animal {
        +String name
        +int age
        +makeSound() void
    }
    class Dog {
        +String breed
        +bark() void
    }
    Animal <|-- Dog`,
    groups: [
      { title: 'palette.groups.class', items: [
        { label: 'palette.items.classBlock', kind: 'block', snippet: 'class Name {\n    +String field\n    +method() void\n}', svg: 'classBlock' },
        { label: 'palette.items.emptyClass', kind: 'line',  snippet: 'class Name',                                              svg: 'classEmpty' },
      ]},
      { title: 'palette.groups.relations', items: [
        { label: 'palette.items.inheritance', kind: 'line', connector: true, snippet: 'A <|-- B',            svg: 'inherit' },
        { label: 'palette.items.composition', kind: 'line', connector: true, snippet: 'A *-- B',             svg: 'compose' },
        { label: 'palette.items.aggregation', kind: 'line', connector: true, snippet: 'A o-- B',             svg: 'aggregate' },
        { label: 'palette.items.association', kind: 'line', connector: true, snippet: 'A --> B',             svg: 'arrow' },
        { label: 'palette.items.dependency', kind: 'line', connector: true, snippet: 'A ..> B',             svg: 'arrowDash' },
        { label: 'palette.items.realization', kind: 'line', connector: true, snippet: 'A <|.. B',            svg: 'realize' },
      ]},
      { title: 'palette.groups.cardinality', items: [
        { label: 'palette.items.oneToMany', kind: 'line', connector: true, snippet: 'A "1" --> "*" B : has',     svg: 'oneToMany' },
        { label: 'palette.items.oneToOne', kind: 'line', connector: true, snippet: 'A "1" --> "1" B : owns',    svg: 'oneToOne' },
      ]},
    ],
  },

  state: {
    starter:
`stateDiagram-v2
    [*] --> Idle
    Idle --> Loading : fetch
    Loading --> Success : ok
    Loading --> Error : fail
    Success --> [*]
    Error --> Idle : retry`,
    groups: [
      { title: 'palette.groups.states', items: [
        { label: 'palette.items.simpleState', kind: 'line',  snippet: 'state Name',                                         svg: 'rounded' },
        { label: 'palette.items.composite', kind: 'block', snippet: 'state Outer {\n    Inner\n}',                             svg: 'composite' },
        { label: 'palette.items.choice', kind: 'line',  snippet: 'state choice <<choice>>',                            svg: 'diamond' },
      ]},
      { title: 'palette.groups.transitions', items: [
        { label: 'palette.items.startToState', kind: 'line', snippet: '[*] --> Idle',        svg: 'stateStart' },
        { label: 'palette.items.stateToEnd', kind: 'line', snippet: 'Idle --> [*]',        svg: 'stateEnd' },
        { label: 'palette.items.transition', kind: 'line', connector: true, snippet: 'A --> B',             svg: 'arrow' },
        { label: 'palette.items.labeled', kind: 'line', connector: true, snippet: 'A --> B : event',     svg: 'arrowLabel' },
      ]},
      { title: 'palette.groups.notes', items: [
        { label: 'palette.items.note', kind: 'line', snippet: 'note right of A : note text', svg: 'note' },
      ]},
    ],
  },

  er: {
    starter:
`erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--|{ LINE_ITEM : contains
    CUSTOMER {
        string name
        string email
    }
    ORDER {
        int orderId
        date created
    }`,
    groups: [
      { title: 'palette.groups.entity', items: [
        { label: 'palette.items.entityWithFields', kind: 'block', snippet: 'ENTITY {\n    string field1\n    int field2\n}', svg: 'entity' },
        { label: 'palette.items.emptyEntity', kind: 'line',  snippet: 'ENTITY',                                          svg: 'box' },
      ]},
      { title: 'palette.groups.relations', items: [
        { label: 'palette.items.oneToMany', kind: 'line', connector: true, snippet: 'A ||--o{ B : has',    svg: 'erOneMany' },
        { label: 'palette.items.oneToOne', kind: 'line', connector: true, snippet: 'A ||--|| B : owns',   svg: 'erOneOne' },
        { label: 'palette.items.manyToMany', kind: 'line', connector: true, snippet: 'A }o--o{ B : tags',   svg: 'erManyMany' },
        { label: 'palette.items.zeroOrOne', kind: 'line', connector: true, snippet: 'A |o--|| B : may',    svg: 'erZeroOne' },
        { label: 'palette.items.oneOrMany', kind: 'line', connector: true, snippet: 'A ||--|{ B : must',   svg: 'erOneOrMany' },
      ]},
    ],
  },

  gantt: {
    starter:
`gantt
    title Project plan
    dateFormat YYYY-MM-DD
    axisFormat %b %d

    section Design
    Wireframes        :a1, 2026-05-15, 5d
    Visual design     :after a1, 7d

    section Build
    Backend           :b1, 2026-05-20, 14d
    Frontend          :after b1, 10d
    QA                :crit, 2026-06-10, 5d`,
    groups: [
      { title: 'palette.groups.structure', items: [
        { label: 'palette.items.title', kind: 'line', snippet: 'title Project plan',           svg: 'title' },
        { label: 'palette.items.dateFormat', kind: 'line', snippet: 'dateFormat YYYY-MM-DD',        svg: 'calendar' },
        { label: 'palette.items.section', kind: 'line', snippet: 'section Phase name',           svg: 'section' },
      ]},
      { title: 'palette.groups.tasks', items: [
        { label: 'palette.items.task', kind: 'line', snippet: 'Task name :a1, 2026-05-15, 5d',         svg: 'task' },
        { label: 'palette.items.afterPrevious', kind: 'line', snippet: 'Task name :after a1, 7d',               svg: 'taskAfter' },
        { label: 'palette.items.milestone', kind: 'line', snippet: 'Milestone :milestone, 2026-05-20, 0d',  svg: 'milestone' },
        { label: 'palette.items.critical', kind: 'line', snippet: 'Critical task :crit, 2026-05-15, 3d',   svg: 'critical' },
        { label: 'palette.items.done', kind: 'line', snippet: 'Past task :done, 2026-05-01, 5d',       svg: 'done' },
        { label: 'palette.items.active', kind: 'line', snippet: 'Current task :active, 2026-05-10, 5d',  svg: 'active' },
      ]},
    ],
  },

  pie: {
    starter:
`pie title Browser usage
    "Chrome" : 65
    "Safari" : 18
    "Firefox" : 9
    "Edge" : 5
    "Other" : 3`,
    groups: [
      { title: 'palette.groups.structure', items: [
        { label: 'palette.items.title', kind: 'line', snippet: 'title Pie title',     svg: 'title' },
      ]},
      { title: 'palette.groups.slices', items: [
        { label: 'palette.items.slice', kind: 'line', snippet: '"Label" : 25',        svg: 'slice' },
      ]},
    ],
  },

  journey: {
    starter:
`journey
    title Booking a flight
    section Search
        Visit site: 5: User
        Compare prices: 3: User
    section Book
        Enter details: 2: User, System
        Pay: 4: User, Payment
    section After
        Receive ticket: 5: User, Email`,
    groups: [
      { title: 'palette.groups.structure', items: [
        { label: 'palette.items.title', kind: 'line', snippet: 'title My journey',                        svg: 'title' },
        { label: 'palette.items.section', kind: 'line', snippet: 'section Phase',                           svg: 'section' },
      ]},
      { title: 'palette.groups.tasks', items: [
        { label: 'palette.items.task', kind: 'line', snippet: 'Task name: 5: Actor',                     svg: 'smiley' },
        { label: 'palette.items.multiActor', kind: 'line', snippet: 'Task name: 3: User, System',              svg: 'people' },
      ]},
    ],
  },

  mindmap: {
    starter:
`mindmap
  root((Project))
    Goals
      Ship MVP
      Get feedback
    Risks
      Scope creep
      Tech debt
    Team
      Design
      Engineering`,
    groups: [
      { title: 'palette.groups.nodes', items: [
        { label: 'palette.items.rootCircle', kind: 'line', snippet: 'root((Title))',           svg: 'circle' },
        { label: 'palette.items.topicBranch', kind: 'line', snippet: 'Branch label',            svg: 'branch' },
        { label: 'palette.items.squareNode', kind: 'line', snippet: '[Square]',                svg: 'box' },
        { label: 'palette.items.rounded', kind: 'line', snippet: '(Rounded)',               svg: 'rounded' },
        { label: 'palette.items.cloud', kind: 'line', snippet: ')Cloud(',                 svg: 'cloud' },
      ]},
    ],
  },

  gitgraph: {
    starter:
`gitGraph
    commit id: "init"
    branch feature
    checkout feature
    commit id: "wip"
    commit id: "done"
    checkout main
    merge feature
    commit id: "release"`,
    groups: [
      { title: 'palette.groups.commits', items: [
        { label: 'palette.items.commit', kind: 'line', snippet: 'commit',                          svg: 'commit' },
        { label: 'palette.items.commitWithId', kind: 'line', snippet: 'commit id: "msg"',                svg: 'commitId' },
        { label: 'palette.items.taggedCommit', kind: 'line', snippet: 'commit tag: "v1.0"',              svg: 'tag' },
      ]},
      { title: 'palette.groups.branches', items: [
        { label: 'palette.items.gitBranch', kind: 'line', snippet: 'branch feature',                  svg: 'gitBranch' },
        { label: 'palette.items.checkout', kind: 'line', snippet: 'checkout main',                   svg: 'checkout' },
        { label: 'palette.items.merge', kind: 'line', snippet: 'merge feature',                   svg: 'gitMerge' },
      ]},
    ],
  },

  timeline: {
    starter:
`timeline
    title Company history
    section 2020s
        2020 : Founded
             : First hire
        2022 : Series A
             : Launched product
        2024 : 100 customers
        2026 : Series B`,
    groups: [
      { title: 'palette.groups.structure', items: [
        { label: 'palette.items.title', kind: 'line', snippet: 'title Timeline title',                            svg: 'title' },
        { label: 'palette.items.section', kind: 'line', snippet: 'section Era name',                                svg: 'section' },
      ]},
      { title: 'palette.groups.events', items: [
        { label: 'palette.items.event', kind: 'line', snippet: '2026 : Event description',                        svg: 'event' },
      ]},
    ],
  },

  quadrant: {
    starter:
`quadrantChart
    title Reach vs engagement
    x-axis Low reach --> High reach
    y-axis Low engagement --> High engagement
    quadrant-1 Stars
    quadrant-2 Niche
    quadrant-3 Avoid
    quadrant-4 Mainstream
    Campaign A: [0.3, 0.6]
    Campaign B: [0.45, 0.23]
    Campaign C: [0.57, 0.69]
    Campaign D: [0.78, 0.34]`,
    groups: [
      { title: 'palette.groups.structure', items: [
        { label: 'palette.items.title', kind: 'line', snippet: 'title Chart title',                               svg: 'title' },
        { label: 'palette.items.xAxis', kind: 'line', snippet: 'x-axis Low --> High',                             svg: 'xAxis' },
        { label: 'palette.items.yAxis', kind: 'line', snippet: 'y-axis Low --> High',                             svg: 'yAxis' },
      ]},
      { title: 'palette.groups.quadrants', items: [
        { label: 'palette.items.quadrantLabel', kind: 'line', snippet: 'quadrant-1 Top right',                            svg: 'quadrant' },
      ]},
      { title: 'palette.groups.points', items: [
        { label: 'palette.items.dataPoint', kind: 'line', snippet: 'Label: [0.5, 0.5]',                               svg: 'point' },
      ]},
    ],
  },
};
