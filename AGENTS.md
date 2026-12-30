# AGENTS.md

## Project Context

This repository holds several Visual Studio Code extensions, one per top-level folder, each built, run and published on its own:

| Folder    | Name                                                 | What it is                                                                                                                                    | Runs in VS Code for the web | README                               |
| --------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------ |
| `cacdhc/` | Custom Accentuation Color Dark High Contrast (theme) | VS Code's Dark High Contrast theme with a customizable accent color                                                                           | Yes                         | [cacdhc/README.md](cacdhc/README.md) |
| `fm/`     | foss-mermaid                                         | Visual editor for Mermaid diagrams (`.mmd`, `.mermaid`), with Mermaid bundled                                                                 | Yes                         | [fm/README.md](fm/README.md)         |
| `fo/`     | foss-office                                          | Editors and viewers for Markdown, Word documents, spreadsheets, Parquet, presentations, PDF, eBooks and xMind, built on open-source libraries | Yes                         | [fo/README.md](fo/README.md)         |
| `gvo/`    | Git View Online                                      | Opens or copies the web URL of a file on its Git platform (GitHub, GitLab, Bitbucket, Forgejo), public or private, hosted or self-hosted      | Yes                         | [gvo/README.md](gvo/README.md)       |

They are published to the VS Code Marketplace by the GitHub Actions workflow in `.github/workflows/`.

## About me

<!-- TODO: who you are, your role, your level of expertise in the domain,
     anything the agent should tailor its output to -->

## Communication style

<!-- TODO: how the agent should talk to you — tone, verbosity, format
     (e.g. "terse, bullet points, no preamble" or "explain reasoning first") -->

## Rules

- Markdown is never hard-wrapped: a paragraph, a list item or a table row stays on one line, however long, and a line break goes only where Markdown needs one (between blocks, list items, table rows, inside code blocks). This holds for every Markdown text written or edited: `.md` files (READMEs, skills, agent instructions), GitHub issue and pull request bodies and comments. The only exception is a test sample whose wrapping is what it tests (under `fo/test/markdown/`, `fo/test/sources/`)
- Commits use the standard git commands: `git add <files>`, `git commit -m "<message>"`, `git push`. Never commit or push without the user's approval. Any tooling the contributor has installed may turn these commands into its own equivalent (e.g. a commit helper that also pushes): then follow what it gives
  - Message: one line, `<type>(<component>): <subject>`, at most 72 characters, Conventional Commits style. No body and no trailer (no `Co-Authored-By`, no `Signed-off-by`), whatever the default attribution says. The only second line allowed is the issue reference, as its own paragraph: `git commit -m "<type>(<component>): <subject>" -m "ref: #<issue number>"`
  - Type, chosen from the change: `feat` (a new capability, a setting, a section of documentation), `fix` (a correction or an adjustment of existing behavior, a removal included), `perf`, `refactor`, `style`, `docs` (documentation or agent instructions alone), `test`, `build` (bundler, dependencies, lock files), `ci` (`.github/` changes to how the pipeline runs), `chore`, `revert`; the first one that fits, in that order
  - Component: the extension's folder (`cacdhc`, `fm`, `fo`, `gvo`) for a file in it, or a root file changed for an extension (its row in the root `README.md`, its `.gitignore` lines); `ci` for `.github/`; a root file changed on its own takes its name without leading dot or extension (`AGENTS.md` → `AGENTS`). Several components are comma-separated and sorted: `ci,fo`. For `fo`, the component stays `fo` (never `fo/<part>`)
  - Subject: what the commit does, lowercase, short, without apostrophes. A `fo` subject ends by naming the part changed, from the "Supported formats" table of `fo/README.md`: "in the markdown editor", "in the pdf viewer"; "in all viewers" for a change shared by several, "in the readme" for `fo/README.md` alone, or what it is about ("in the build", "in the translations"). Examples: `fix(fo): keep html blocks intact in the markdown editor`, `feat(fo): add a setting to block google fonts in the document editor`
  - Several commits are split by coherent change, each command list starting with its own `git add <files>`
  - At the end of every request that changed a versioned file, the results message shows the commit commands, then asks whether to run them (Yes / No), the commands written in the question itself, naming the branch (and saying so when it is `main`, the default branch)
  - Order of the results message: first the full report of what was done, then, when screenshots are affected, the screenshot prompts (see the `screenshots` skill), then the sandbox question, then, for an extension with translations, the translation prompts (see the `translations` skill), and only then the commit command(s) and the commit prompt. A screenshot prompt answered with "exit here" ends the request there, with neither commit command nor further prompt
  - The screenshot prompts, the sandbox question and the translation prompts do not count as other questions for the user: once they are answered (and the screenshots updated if asked), the commit prompt still follows, its commands covering the new images. Other questions left open at the end: the commands are shown, without the commit prompt
  - A trial ("try option 2", "for testing") ends with the report alone: no commit command, no screenshot prompt, no sandbox question
- GitHub issues (repository `JayBeeDe/vscode_extensions`), whether created from work here (a plan, a bug found) or worked on here:
  - Label: the extension's folder name (`cacdhc`, `fm`, `fo`, `gvo`), as for the commit component; one label per extension concerned
  - Issue type, chosen from the content without asking: `Feature` for a new capability (the commit type `feat`), `Bug` for a correction (`fix`), `Task` otherwise
  - Always set both when creating an issue, and check them on an existing issue before working on it. The installed `gh` is old (no `gh label`, no `--type`): set them through the API, e.g. `echo '{"labels":["fo"]}' | gh api -X POST repos/JayBeeDe/vscode_extensions/issues/<number>/labels --input -`, and for the type the GraphQL mutation `updateIssueIssueType` with the issue's node id and the type's id (`repository { issueTypes(first: 20) { nodes { id name } } }`)
  - Working on an issue: its label gives the commit component, its type the commit type, and its number goes in the `ref: #<issue number>` line of the commit
  - An issue entirely resolved (everything it asks done, the commits holding it made and pushed) is closed right away: `gh issue comment <number> --repo JayBeeDe/vscode_extensions --body "<message>"`, then `gh issue close <number> --repo JayBeeDe/vscode_extensions` (the installed `gh` has no `--comment` on `issue close`), the comment saying explicitly what resolved it (the fix, the commits, what was checked); the results message then tells the user it was closed. An issue only partly resolved stays open, with what is left said in the results message. If `gh` is not installed or not authenticated (`gh auth status` fails), the results message asks the user to close the issue themselves, giving its number and the message to close it with

## File Naming Convention

- Extension folders are named from the extension's initials: `cacdhc` (Custom Accentuation Color Dark High Contrast), `fm` (foss-mermaid), `fo` (foss-office), `gvo` (Git View Online)
- TypeScript modules in camelCase (`linkHoverTooltip.ts`), React components in PascalCase (`Word.tsx`)
- LESS partials start with an underscore (`_panel.less`) and are imported by `index.less`
- Test samples go in `fo/test/<viewer>/`, one folder per viewer (see `fo/test/README.md`)
- What a shared skill (`.claude/skills/<skill>/`) needs to know about one extension goes in `<ext>/skills/<skill>.json`, named after the skill (`fo/skills/screenshots.json`), and the code it runs for that extension only, if any, next to it in `<ext>/skills/<skill>.mjs` (`fo/skills/translations.mjs`). `skills/` stays out of the `files` list of the extension's `package.json`, so it is never packaged

## Folder structure

```
.
├── .claude/skills/      skills shared by every extension (screenshots, translations)
├── .github/workflows/   publishing to the VS Code Marketplace
├── cacdhc/              the theme
├── fm/                  foss-mermaid
├── fo/                  foss-office
└── gvo/                 Git View Online
```

## Agent behavior

- Run, from the extension's folder: `npm run build` after every change (it also builds `fo/vditor/`), `npm run lint`, and `npm run i18n:check` in an extension with translations (`skills/translations.json`: `cacdhc`, `fm`, `fo`, `gvo`)
- A user-facing string of `cacdhc`, `fm`, `fo` or `gvo` goes in all 8 `<ext>/i18n/<language>.json`; `fo/vditor/src/js/i18n/` and `<ext>/package.nls*.json` are generated from them at build time (git-ignored): never edit them. A manifest string (`package.json`: command titles, settings descriptions) is a `%key%` whose text is in the `manifest` section of the language files
- In any extension with translations, a string no longer used is removed from every language file, not only from English (for `cacdhc`, `fm`, `fo` and `gvo`: all 8 `<ext>/i18n/<language>.json`). An unused key reported by the i18n check is checked by hand first: one still read in a way the check doesn't see (a key built from a variable, a key passed along before being translated) gets the check taught to see it, rather than removed
- Check a change in a real browser before reporting it done: for `fo`'s Markdown editor, a page loading `fo/resource/markdown/dist/` driven by `puppeteer-core` with the installed Chromium (`/usr/bin/chromium-browser`). That Chromium is a snap: it cannot read `/tmp` nor hidden folders, so the test page and scripts go in `fo/sandbox/<subfolder>` (git-ignored), the subfolder named after the GitHub issue worked on (`issue-16`), or a short topic when there is none (`presentation-timer`). When the task is done, ask the user whether to keep or remove that subfolder, just before the commit prompt (not after a trial, see the commit process)
- Say what was tested and how, and what was not (e.g. "not tried in VS Code itself")
- Every new feature of `fo` comes with a sample file under `fo/test/` that shows it, so it can be tried by hand: in the viewer's folder (`fo/test/<viewer>/`). The Markdown samples are written by hand in `fo/test/markdown/` and listed in its `README.md`. The other viewers' samples are generated: change `fo/test/sources/` (for the `.docx`, `.pptx` and `.epub`) or `fo/test/generate-samples.mjs`, run `node test/generate-samples.mjs`, and describe what to check in `fo/test/README.md`
- Screenshots: when a change alters anything visible in a screenshot shown in an extension's `README.md`, follow the `screenshots` skill (`.claude/skills/screenshots/SKILL.md`), for every extension: it offers the affected screenshots to the user, then updates them, or lists them as out of date. What is particular to one extension's screenshots (samples, themes, steps) stays in that extension's folder, in its `skills/screenshots.json`.
- Translations: before the commit prompt of a request that changed an extension with a `skills/translations.json`, follow the `translations` skill (`.claude/skills/translations/SKILL.md`): it runs the i18n check, then offers to translate, exclude or leave each missing translation. The keys a language leaves in English on purpose are listed in that file's `exclude`

## Success Criteria

- The build passes, the lint and (for `fo`) the i18n check report no error
- The change was checked working, in a browser or in the dev window (`npm run desktop`)
- A user-visible change (setting, behavior, internet access) is reflected in the extension's `README.md`
- The screenshots showing what changed are offered to the user, then updated, or listed as out of date
- A new `fo` feature has its sample under `fo/test/`
- The results message ends with the commit command(s), following the commit rules above
