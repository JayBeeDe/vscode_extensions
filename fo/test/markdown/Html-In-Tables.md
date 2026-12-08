# HTML in Tables

Each row holds HTML in its second cell. In both edit modes (WYSIWYG and IR), check that the cell shows what its HTML says, then save: the first table must stay exactly as written, and the second one must be converted as its last column says.

| Case                    | Cell                                                                 | Shown                                        |
| ----------------------- | -------------------------------------------------------------------- | -------------------------------------------- |
| Line break              | line one<br>line two                                                 | two lines                                    |
| Line break, self-closed | line one<br/>line two                                                | two lines                                    |
| Line break, spaced      | line one<br />line two                                               | two lines                                    |
| List                    | <ul><li>one</li><li>two</li></ul>                                    | a list                                       |
| Details                 | <details><summary>more</summary>body</details>                       | "more", opening on "body"                    |
| Paragraph               | <p>para</p>                                                          | "para"                                       |
| Division                | <div>block</div>                                                     | "block"                                      |
| Entity in HTML          | <code>a &lt; b</code>                                                | `a < b`, saved `&lt;`                        |
| Keys                    | press <kbd>Ctrl</kbd>+<kbd>S</kbd>                                   | a space after "press"                        |
| Comment                 | before <!-- hidden --> after                                         | "before after"                               |
| Escaped pipe            | a \| b                                                               | a pipe, its spaces kept                      |
| Styled text             | <span style="color:red">red</span> text                              | red "red"                                    |
| Marks                   | <mark>marked</mark> <u>under</u> x<sup>2</sup> H<sub>2</sub>O        | highlight, underline, superscript, subscript |
| Entities                | a&nbsp;b &amp; c                                                     | "a b & c"                                    |
| Image with a size       | icon <img src="../../images/markdown.png" alt="markdown" width="16"> | a 16 px icon after "icon"                    |

Links and bold or italic text written in HTML are saved as Markdown, as anywhere else (markdownlint's MD033):

| Case            | Cell                                   | Saved as                      |
| --------------- | -------------------------------------- | ----------------------------- |
| Link            | <a href="https://example.com">link</a> | `[link](https://example.com)` |
| Bold and italic | <b>bold</b> <i>it</i>                  | `**bold** *it*`               |
