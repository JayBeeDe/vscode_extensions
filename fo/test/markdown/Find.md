# Find

The **quick brown** `fox` jumps over the <mark>lazy</mark> dog, then swims across [the river](river.md).

Open the find bar (`Ctrl+F`, or the search button next to the outline's) and type each search below, as
written: the Markdown and HTML around the words are ignored, and the first match is in the sentence above,
the words found as the page shows them (the searches written below match too, further down).

| Search                    | Finds in the sentence                   |
| ------------------------- | --------------------------------------- |
| `**quick brown**`         | the bold words                          |
| `` `fox` ``               | the inline code                         |
| `<mark>lazy</mark> dog`   | the highlighted word and the next       |
| `[the river](river.md)`   | the link's text, not its address        |
| `brown fox jumps`         | across the bold, the code and the text  |

Replace (`Ctrl+H`) works across the formatting too: replace `brown fox jumps` with `red fox leaps` (the
first match, in the sentence), save, and the sentence reads `The **quick red fox leaps** over...`, the
bold kept where words remain in it.

With **Use Regular Expression** on, the search is taken as written: `\*\*` finds nothing, the stars
being Markdown, not text.
