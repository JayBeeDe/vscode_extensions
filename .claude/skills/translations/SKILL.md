---
name: translations
description: Check an extension's translations against English before the commit prompt, list the missing ones, and offer to translate them, exclude them or leave them, section by section down to each key. Use at the end of every request that changed an extension with a skills/translations.json, just before the commit prompt, or when asked to check, list, complete or exclude translations. No paid calls.
argument-hint: "[extension folder]"
---

# translations

Check an extension's translations, then deal with the missing ones with the user before the commit prompt.

This is a utility skill for every extension of the repository (one per top-level folder, see `AGENTS.md`): the process below is the same for all of them, and what is particular to one extension lives in that extension's folder, in `<ext>/skills/translations.json`, never here. Every rule of the repository's `AGENTS.md` still applies, in particular the order of the results message and the commit process. Below, `<ext>` stands for an extension's folder; paths are relative to the repository root.

Never run after a trial ("try option 2", "for testing"): a trial ends with the report alone.

## Enabling it in an extension

The skill is enabled in an extension that has `<ext>/skills/translations.json` (for now: `cacdhc`, `fm`, `fo`, `gvo`). In such an extension:

1. `skills/translations.json`, see below
2. the `i18n:check` entry in the `scripts` of its `package.json`, exactly `"i18n:check": "node ../.claude/skills/translations/scripts/translations.mjs"`: added when missing, corrected when it runs something else. Checked every time this skill runs
3. `skills/` kept out of the `files` list of its `package.json`, so that it is never packaged
4. with `manifest` (below): the extension's `build` script starts with `node ../.claude/skills/translations/scripts/translations.mjs --nls`, `package.nls*.json` is in the `files` list of its `package.json` and git-ignored (`*/package.nls*.json` in the root `.gitignore`)

### The configuration file

`<ext>/skills/translations.json`, every path in it relative to `<ext>/`:

- `directory`: the folder of the language files, `<language>.json` each (default `i18n`)
- `base`: the reference language, complete, the fallback of the others (default `en`)
- `exclude`: the keys a language leaves out on purpose, by language, `"*"` for every language: `{ "*": ["document.toolbar.openShortcut"], "de": ["markdown.link"] }`. A key, or a whole section ending in `.*` (`"pdf.find.*"`). An excluded key is never reported as missing, nor offered in the prompts, and counts as done in the coverage, until it is removed from the file by hand. The prompts add keys one by one; the developer may edit the list by hand
- `manifest`: the section of the language files holding the texts of the manifest (`"manifest"`), for an extension that translates its `package.json` (command titles, settings): there each text is a `%key%`, its key relative to that section (`%commands.copyUrl%` is `manifest.commands.copyUrl`), and `--nls` writes the `package.nls*.json` files VS Code reads. The check reports a `%key%` without a text in the base language (an error), and a text no `%key%` uses (a warning). Without `manifest`, a `%key%` in `package.json` is an error
- `sameInEveryLanguage`: values a language may keep identical to English without being reported as an untranslated copy (product names: `"Markdown"`)
- `usage`: the keys the code uses, by section of the language files: each key the code uses must exist in the base language (an error), each key of the base language must be used (a warning). Each section has:
  - `files` and `exclude`: the files reading it (folders walked, `.ts`, `.tsx`, `.js`, `.mjs`, `.html`, or those matching `ext`, a regular expression: `"\\.json$"` for the `%key%` strings of a `package.json`), relative to `<ext>/`
  - `calls`: regular expressions (as JSON strings) whose first group is a key, without the section: `"\\bi18n\\(\\s*['\"]([^'\"]+)['\"]"` for `i18n('common.open')`
  - `prefixes`: regular expressions whose first group starts keys built at run time (`` $t(`tips.${name}.title`) ``): the keys starting with it count as used
  - `mentions`: `true` when the code also builds keys from their name: a key whose last part appears quoted or after a dot in the files counts as used
  - `id`: `{ "separator": "_", "skip": "^[@[]" }` when the code names a key by an id, its path without the section, joined with `separator`, without the parts matching `skip` (PDF.js: `pdf.find.match.count.[one]` is `find_match_count`)
  - `undefinedKeys`: `false` when the code reads keys with fallbacks of its own (or the patterns match other objects too): no error for a key missing from the base language
  - `note`: free text, why the section is configured so (JSON has no comments)
- `hardCoded`: user-visible text written in the code instead of a key (a warning): `files`, a list of `{ files, exclude, ext }` (`ext` a regular expression, `"\\.ts$"`), and `patterns`, regular expressions where `{literal}` stands for a string literal of two letters or more (`"\\btip:\\s*{literal}"`). A line holding `i18n-ignore` is skipped, as are comments
- `checks`: the extension's own checks, what the configuration above cannot express: a module exporting `check({ root, config, languages })`, returning `{ errors, warnings }` (for `fo`: `skills/translations.mjs`, next to its `skills/translations.json`, the language files imported by the runtime, the manifest's strings, the Vditor languages)

A plural form a language does not have (`few` in German, `[one]` in Japanese, from `Intl.PluralRules`) needs no translation: never reported, never listed in `exclude`. The other way round, a language may hold plural forms the base language lacks (Russian `few` and `many` under a key English writes with `one` and `other`): they are checked against the base language's `other` form, and `--write` inserts them in the plural order

### The script

[`scripts/translations.mjs`](scripts/translations.mjs), run from the extension's folder (`npm run i18n:check`) or from anywhere with `--root <ext>`:

- no option: the errors, the missing translations by language with their English text, the coverage of each language by section, the count of warnings (`--verbose` lists the other warnings, `--summary <file>` appends it all as Markdown). Errors make it fail; missing translations are warnings
- `--json`: `{ errors, coverage, missing, texts, prompts }`, `missing` the keys each language lacks, `texts` their English text, `prompts` the prompt tree (see Steps)
- `--exclude <language>:<key>…`: adds keys to `exclude` in `skills/translations.json`
- `--nls`: writes the `package.nls*.json` files from the `manifest` section, `package.nls.json` from the base language and `package.nls.<language>.json` from each other one (what it translates; VS Code falls back to the base language), copied for the regions VS Code names some languages with (`pt-br`, `zh-cn`, `zh-tw`); removes the earlier ones first, and fails when a `%key%` has no text. Run by the extension's build: the files are generated, never edited
- `--write <file.json>`: writes translations, `{ "<language>": { "<key>": "<text>" } }`, each key inserted in the language's file after the nearest key before it in English (its section created when missing), the rest of the file unchanged. A text identical to English is not written: the key is added to the language's `exclude` instead (English is shown anyway). It prints the keys written and those excluded, by language

## When it applies

At the end of every request that changed an extension with the skill enabled (not after a trial), after the screenshot prompts and the sandbox question, just before the commit commands and the commit prompt (see `AGENTS.md`). Also when asked to check, list, complete or exclude translations.

## Steps

1. Check the `i18n:check` entry of `<ext>/package.json` (Enabling it, step 2), then run `npm run i18n:check` in `<ext>/`. Errors are fixed as part of the request's work. No missing translation (every language at 100%): nothing to ask, on to the commit prompt
2. Run `node .claude/skills/translations/scripts/translations.mjs --root <ext> --json` and take its `prompts`: one node per language and top-level section holding missing keys, already narrowed down to the deepest section holding them all (`host.loading` rather than `host` when only `host.loading` is missing). Each node has an `id` (`1`, `1.2`, `1.2.3`), a `title` (`host.loading section is missing for German (de) (14 keys)`, or "partially missing" when the language holds some of its keys), its `keys`, a `kind` (`section`, `keys` for a group of keys, `key` for one), and `children`, its details: its own keys as one group, then each subsection; a node holding keys only has one child per key
3. The prompt queue starts with the top-level nodes, in order. Ask them with AskUserQuestion, up to 4 per call, the first ones of the queue, until it is empty. Each question:
   - its text: the node's `title`, then its keys with their English text (from `texts`), at most 15 and "…and n more"; for a node that is not a single key, it ends with: `Or answer "manual" to edit skills/translations.json yourself.`
   - its header: the language and the id, `de 1.2`
   - a node that is not a single key: the options "Update them all" (Claude translates them), "Exclude them all" (added to `exclude`, never asked again), "Ignore them all" (nothing done), "Let me choose in details". "Let me do it manually in the skills/translations.json file" is the answer "manual" typed in Other: AskUserQuestion takes 4 options at most
   - a single key (the deepest level): the options "Update it", "Exclude it", "Ignore it", and no details
4. Each answer, applied before the next call:
   - update: translate each key into the language (step 5), written with `--write`. A key whose translation comes out the same as English ("Zoom" in German) is excluded for that language instead of written, by `--write` itself: never asked again
   - exclude: `--exclude <language>:<key>` for each key, every key listed (never a `.*` section: a key added later to the section must still be asked)
   - ignore: nothing written; its keys are not asked again during this request, even after a refresh
   - details: the node's `children` take its place at the front of the queue, in order (asked in the next call)
   - manual: tell the user to edit `<ext>/skills/translations.json` (its `exclude`), then ask whether they are done ("Done" / "Skip the remaining prompts"). On "Done": run `--json` again and rebuild the queue from its new `prompts`, leaving out the keys already updated, excluded or ignored during this request; the questions already answered are not asked again. On "Skip the remaining prompts": the queue is emptied
5. Translating: Claude translates by itself, no other tool. Each text keeps the placeholders of English (`{count}`, `{[ plural(total) ]}`, ICU plurals) and a plural form only where the language has it; follows the terms and style already used in that language's file (read the neighbouring keys of the section: tone, capitalization, the word chosen for "spreadsheet", "Save", ...); stays as short as English when it is a button or a menu item. The translations go to a file in `<ext>/sandbox/translations/` (git-ignored), passed to `--write`, then deleted with that folder at the end
6. Once the queue is empty, if anything was written: `npm run build` (for `fo`, also to rebuild the Markdown editor's generated languages), `npm run i18n:check` (no error, the coverage as expected) and the lint, in `<ext>/`
7. Back to `AGENTS.md`'s results message: say, by language, the keys translated (with the text written), excluded (by an answer, or because the translation was the same as English) and ignored, and the coverage now; then the commit command(s), the translations in a commit of their own: `git add <ext>/<directory> <ext>/skills/translations.json`, with the type `fix` and, for `fo`, a subject ending "in the translations" (`fix(fo): add the missing german and spanish texts in the translations`). The translation prompts do not count as questions left open: the commit prompt still follows them
