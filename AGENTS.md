# AGENTS.md

## Project Context

This repository holds several Visual Studio Code extensions, one per top-level folder, each built, run and published on its own:

| Folder    | Name                                                 | What it is                                                                                                                                    | Runs in VS Code for the web | README                               |
| --------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------ |
| `cacdhc/` | Custom Accentuation Color Dark High Contrast (theme) | VS Code's Dark High Contrast theme with a customizable accent color                                                                           | Yes                         | [cacdhc/README.md](cacdhc/README.md) |
| `fo/`     | foss-office                                          | Editors and viewers for Markdown, Word documents, spreadsheets, Parquet, presentations, PDF, eBooks and xMind, built on open-source libraries | Yes                         | [fo/README.md](fo/README.md)         |
| `gvo/`    | Git View Online                                      | Opens or copies the web URL of a file on its Git platform (GitHub, GitLab, Bitbucket, Forgejo), public or private, hosted or self-hosted      | No                          | [gvo/README.md](gvo/README.md)       |

They are published to the VS Code Marketplace by the GitHub Actions workflow in `.github/workflows/`.

## About me

<!-- TODO: who you are, your role, your level of expertise in the domain,
     anything the agent should tailor its output to -->

## Communication style

<!-- TODO: how the agent should talk to you — tone, verbosity, format
     (e.g. "terse, bullet points, no preamble" or "explain reasoning first") -->

## Rules

- Commits go through the `gc` skill, which holds every commit rule (the commands, their fallback, the message and the component convention, this repository's included). Never commit or push without the user's approval. When the skill is not available in the session (e.g. Claude Code on the web), the commit step is skipped silently: no commit command, no commit prompt, no mention of commits or of the skill, and never any commit. What this repository adds to it:
  - Order of the results message: first the full report of what was done, then, when screenshots are affected, the screenshot prompts (see Screenshots under Agent behavior), then the sandbox question, and only then the commit command(s) and the commit prompt. A screenshot prompt answered with "exit here" ends the request there, with neither commit command nor further prompt
  - The screenshot prompts and the sandbox question do not count as other questions for the user: once they are answered (and the screenshots updated if asked), the commit prompt still follows, its commands covering the new images
  - A trial also ends with no screenshot prompt and no sandbox question
- GitHub issues (repository `JayBeeDe/vscode_extensions`), whether created from work here (a plan, a bug found) or worked on here:
  - Label: the extension's folder name (`cacdhc`, `fo`, `gvo`), as for the commit component; one label per extension concerned
  - Issue type, chosen from the content without asking: `Feature` for a new capability (the commit type `feat`), `Bug` for a correction (`fix`), `Task` otherwise
  - Always set both when creating an issue, and check them on an existing issue before working on it. The installed `gh` is old (no `gh label`, no `--type`): set them through the API, e.g. `echo '{"labels":["fo"]}' | gh api -X POST repos/JayBeeDe/vscode_extensions/issues/<number>/labels --input -`, and for the type the GraphQL mutation `updateIssueIssueType` with the issue's node id and the type's id (`repository { issueTypes(first: 20) { nodes { id name } } }`)
  - Working on an issue: its label gives the commit component, its type the commit type, and its number goes in `ISSUE_REF`
  - An issue entirely resolved (everything it asks done, the commits holding it made and pushed) is closed right away: `gh issue comment <number> --repo JayBeeDe/vscode_extensions --body "<message>"`, then `gh issue close <number> --repo JayBeeDe/vscode_extensions` (the installed `gh` has no `--comment` on `issue close`), the comment saying explicitly what resolved it (the fix, the commits, what was checked); the results message then tells the user it was closed. An issue only partly resolved stays open, with what is left said in the results message. If `gh` is not installed or not authenticated (`gh auth status` fails), the results message asks the user to close the issue themselves, giving its number and the message to close it with

## File Naming Convention

- Extension folders are named from the extension's initials: `cacdhc` (Custom Accentuation Color Dark High Contrast), `fo` (foss-office), `gvo` (Git View Online)
- TypeScript modules in camelCase (`linkHoverTooltip.ts`), React components in PascalCase (`Word.tsx`)
- LESS partials start with an underscore (`_panel.less`) and are imported by `index.less`
- Test samples go in `fo/test/<viewer>/`, one folder per viewer (see `fo/test/README.md`)

## Folder structure

```
.
├── .github/workflows/   publishing to the VS Code Marketplace
├── cacdhc/              the theme
├── fo/                  foss-office
└── gvo/                 Git View Online
```

## Agent behavior

- Run, from the extension's folder: `npm run build` after every change (it also builds `fo/vditor/`), `npm run lint`, and for `fo` `npm run i18n:check`
- A user-facing string of `fo` goes in all 8 `fo/i18n/<language>.json`; `fo/vditor/src/js/i18n/` is generated from them at build time (git-ignored): never edit it
- In any extension with translations, a string no longer used is removed from every language file, not only from English (for `fo`: all 8 `fo/i18n/<language>.json`). An unused key reported by the i18n check is checked by hand first: one still read in a way the check doesn't see (a key built from a variable, a key passed along before being translated) gets the check taught to see it, rather than removed
- Check a change in a real browser before reporting it done: for `fo`'s Markdown editor, a page loading `fo/resource/markdown/dist/` driven by `puppeteer-core` with the installed Chromium (`/usr/bin/chromium-browser`). That Chromium is a snap: it cannot read `/tmp` nor hidden folders, so the test page and scripts go in `fo/sandbox/<subfolder>` (git-ignored), the subfolder named after the GitHub issue worked on (`issue-16`), or a short topic when there is none (`presentation-timer`). When the task is done, ask the user whether to keep or remove that subfolder, just before the commit prompt (not after a trial, see the commit process)
- Say what was tested and how, and what was not (e.g. "not tried in VS Code itself")
- Every new feature of `fo` comes with a sample file under `fo/test/` that shows it, so it can be tried by hand: in the viewer's folder (`fo/test/<viewer>/`). The Markdown samples are written by hand in `fo/test/markdown/` and listed in its `README.md`. The other viewers' samples are generated: change `fo/test/sources/` (for the `.docx`, `.pptx` and `.epub`) or `fo/test/generate-samples.mjs`, run `node test/generate-samples.mjs`, and describe what to check in `fo/test/README.md`
- Screenshots: when a change alters anything visible in a screenshot shown in an extension's `README.md` (`fo/images/screenshot-*.png`, `cacdhc/images/screenshots.png`, `gvo/images/screenshots.png`), every affected screenshot is updated too, after asking the user. Each one is updated the way it was made (for `fo`, both the light and the dark high contrast one, from the same sample file, e.g. `fo/test/markdown/Showcase.md` for the Markdown editor). For `fo`, update them with `npm run screenshots -- --update <name>…` (`fo/scripts/screenshots.mjs`; each screenshot's sample, themes and steps are listed in `fo/scripts/screenshots.json`, where a new screenshot gets its entry), then look at each image it replaced (without `--update`, the images only go to `fo/sandbox/screenshots/out/`). A screenshot that cannot be updated faithfully (VS Code itself, a theme, a composite such as `cacdhc/images/screenshots.kra`) is listed in the results message as out of date, for the user to update. The prompts, at the end of the task, right after the report (none after a trial, see the commit process):
  - One prompt per file type affected (one entry of `fo/scripts/screenshots.json`, e.g. `markdown`), one after the other: whether to update its screenshots, with the answers "Yes" / "No, exit here" / "Show me" (plus the free-text Other), the question itself naming every screenshot that would be updated (e.g. `screenshot-markdown-light.png`, `screenshot-markdown-dark.png`) and the command that updates them
  - Nothing is captured while the prompts go on: each approved file type is set aside, and all of them are updated together in one run after the last prompt (see the last bullet)
  - "Yes": the file type's screenshots set aside for the batch update, then go on to the next file type
  - "No, exit here": stop there: no prompt for the other file types (those already set aside are still updated, see the last bullet), no sandbox question, no commit command, no commit prompt
  - "Show me": open the window exactly as the screenshot will be (same layout, Explorer sections, settings, sample, steps), in one theme only: the one matching the user's current VS Code theme (`workbench.colorTheme` in the user's settings; a dark theme user gets only the dark one, not the light one). For `fo`: `npm run screenshots -- --show <name>-<profile>` (e.g. `folder-dark`), run in the background (`npm run build` first); it captures nothing and ends when the window is closed. Tell the user to close the window when done. Once the window is closed, ask whether the user is satisfied, with the answers "Happy, let's take the screenshot" / "Happy but no screenshot yet, exit here" / "Not happy, exit here":
    - "Happy, let's take the screenshot": as for "Yes" (set aside for the batch update), then go on to the next file type
    - "Happy but no screenshot yet, exit here" or "Not happy, exit here": stop there, as for "No, exit here"
  - After the last file type (or an answer that exits), the batch update of every file type set aside, if any: say explicitly which screenshots (light and dark) are about to be updated, update them in one run (for `fo`: `npm run screenshots -- --update <name> <name>…`), then look at each image. Then, unless an answer exited, the sandbox question, then the commit command(s) and the commit prompt

## Success Criteria

- The build passes, the lint and (for `fo`) the i18n check report no error
- The change was checked working, in a browser or in the dev window (`npm run desktop`)
- A user-visible change (setting, behavior, internet access) is reflected in the extension's `README.md`
- The screenshots showing what changed are offered to the user, then updated, or listed as out of date
- A new `fo` feature has its sample under `fo/test/`
- The results message ends with the commit command(s), following the `gc` skill, when it is available
