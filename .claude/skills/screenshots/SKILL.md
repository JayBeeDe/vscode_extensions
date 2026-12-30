---
name: screenshots
description: Update the screenshots shown in the README.md of this repository's extensions after a change alters anything visible in them, asking the user first, or list them as out of date when they cannot be taken automatically. Use at the end of every request whose change shows in a README screenshot, or when asked to take, update, show or add a README screenshot. No paid calls.
argument-hint: "[extension folder] [screenshot name…]"
---

# screenshots

Offer, then update, the README screenshots a change has made out of date, the way each one was made.

This is a utility skill for every extension of the repository (one per top-level folder, see `AGENTS.md`): the process below is the same for all of them, and what is particular to one extension (its screenshots, samples, themes, steps) lives in that extension's folder, in its configuration file, never here. Every rule of the repository's `AGENTS.md` still applies, in particular the order of the results message and the commit process. Below, `<ext>` stands for an extension's folder; paths are relative to the repository root.

Never run after a trial ("try option 2", "for testing"): a trial ends with the report alone.

## The screenshots of an extension

Its screenshots are the images under `<ext>/images/` that its `README.md` shows.

An extension takes them automatically when it has a `skills/screenshots.json` file in its folder (`<ext>/skills/screenshots.json`): that file is all it needs, the script taking them is this skill's. Any other screenshot (of an extension without that file, or an image the file does not list, such as a composite edited by hand) cannot be updated faithfully: it is listed in the results message as out of date, for the user to update.

### The script

[`scripts/screenshots.mjs`](scripts/screenshots.mjs) (with its helper [`scripts/xunmax.py`](scripts/xunmax.py)), run from the repository root after `npm run build` in `<ext>/` (its `--root` is the extension's folder; VS Code loads the extension from it, as built):

- `node .claude/skills/screenshots/scripts/screenshots.mjs --root <ext> <name|name-profile>…` takes them into `<ext>/sandbox/screenshots/out/` (git-ignored) only, each compared with the one in `<ext>/images/`; no name: all of them
- `… --root <ext> --update <name|name-profile>…` takes them and replaces, in `<ext>/images/`, those that differ (by more than `--threshold`, 99.95% identical pixels by default)
- `… --root <ext> --show <name>-<profile>` captures nothing: it opens the window exactly as the screenshot would be (same layout, sections, settings, sample, steps) and ends when the user closes it
- every automated extension also has it as a command of its own, to run it by hand from its folder without `--root`: `"screenshots": "node ../.claude/skills/screenshots/scripts/screenshots.mjs"` in its `package.json` scripts, then `npm run screenshots -- [--update | --show <name>-<profile>] <name>…` (see "Adding automation to an extension")
- `VERBOSE=1` prints each stage, for a run that fails; a failed capture leaves `failed-<name>-<profile>.png` in the output folder, the window as it was

Each screenshot is a throwaway VS Code (a new profile, the extension loaded from its folder as a development extension), the sample opened from Quick Open once the window is up, then by default the extension's webview (the viewer) waited for, sized (1280x760 by default) and captured with the side bar on its left (300 px wide by default): the Explorer's file tree, the sample alone in its folder, then the sections the entry asks for, VS Code's own Outline and Timeline always hidden. An entry with `window` captures the whole window instead (a theme, a command), and one with `stack` stacks the windows of its profiles into one image. The window is kept focused for VS Code (an open menu or quick input stays open), and the title bar loses its "[Extension Development Host]" prefix.

Requirements: Linux with an X server or XWayland, `code`, `xdotool`, `python3`, and `puppeteer-core`: the extension's own (its `node_modules`), else one installed next to the script (`npm install --no-save puppeteer-core` in `.claude/skills/screenshots/scripts/`, git-ignored), else another extension's of the repository. The VS Code windows open on the user's desktop: tell the user to leave the mouse and keyboard alone while it runs.

### The configuration file

`<ext>/skills/screenshots.json`, every path in it relative to `<ext>/`:

- `profiles` (required): the themes, by name (`light`, `dark`…), each with `settings` (VS Code settings, such as `workbench.colorTheme`), optionally `extends` (another profile, whose settings and extensions it starts from) and `extensions` (other extension folders loaded with it, such as a theme of the repository: `["../<theme folder>"]`)
- `screenshots` (required): one entry per file type, each with:
  - `name`, `file` (the sample, or a folder with `folder`), `profiles` (the profiles it is taken in, one image each)
  - `image`: its file name in `<ext>/images/`, by default `screenshot-<name>-<profile>.png`
  - `sections`: the keys of the side bar sections shown under the file tree (see `sections` below), each one waited for until the viewer fills it
  - `settings`: VS Code settings added to the profile's (e.g. a viewer's own outline closed)
  - `ready`: a CSS selector waited for in the viewer before the capture
  - `commands`: Command Palette titles run once the window is up (e.g. one opening the viewer on a folder)
  - `folder`: `file` is a folder, opened alone and shown whole in the file tree
  - `steps`: played before the capture, each with a `wait` in ms: `{"click": [x, y]}` (from the viewer's top left corner, the window's with `window`) or `{"click": "<workbench selector>"}` (e.g. a menu of the menu bar) or `{"click": {"selector": …, "text": …}}` (an element of the viewer, `text` its exact text when several match), with `"button": "right"` for a context menu, `"count": 2` for a double-click, `{"key": "ArrowRight"}` (or a combination, `"Control+F"`; `"repeat": n` presses it n times, e.g. `"Shift+ArrowDown"` to select lines), `{"type": "text"}`, `{"command": "<Command Palette title>"}`
  - `ignore`: areas `[x, y, width, height]` of the viewer left out of the comparison (a clock)
  - `keepLayout`: side bar and panel left as VS Code shows them
  - `clip` (`{"part": "<workbench selector>", "width": …, "height": …}`, by default the element's own size) and `box` (selectors in the viewer): a part of the workbench instead of the viewer (e.g. `.quick-input-widget`, the Command Palette or an extension's quick pick), with a yellow box around those elements
  - `boxes`: selectors in the workbench (its shadow roots included, where VS Code draws its context menus), each element with a yellow box around it, in a `window` or `clip` capture: a selector (a notification: `.notifications-toasts .notification-toast`), or `{"selector": …, "text": …}` for the element holding that exact text (a context menu's item: `{"selector": ".action-menu-item", "text": "<its title>"}`)
  - `window` (`{"width": …, "height": …}`): the whole window, at that size, captured instead of the viewer (no webview waited for: `ready`, by default a text editor, is waited for in the workbench); with `clip`, the part is taken from that window
  - `workspace`: the folder opened, by default the sample's (e.g. `".."`, the repository, for its file tree)
  - `stack` (`[dx, dy]`): the entry's profiles stacked into its one `image` (by default `screenshot-<name>.png`), the first at the back, each next one moved by `dx`, `dy`; made only when all of them are taken in the same run
  - `files` (with `stack`, instead of `file`): the samples stacked instead of the profiles, in order, in one image per profile (`screenshot-<name>-<profile>.png`)
- `sections`: the extension's side bar sections, in the Explorer's order, by key: `{"<key>": {"title": "<its title>", "id": "<its view id>"}}`. Those with an `id` are hidden when an entry does not ask for them; one without is never hidden (it only shows while its `when` holds). A section that is a webview, not a list, has `content`, the CSS selector of its content in that page: it is shown alone under the file tree, exactly as tall as that content once the steps are played, the file tree taking the rest
- `loading`: the viewer's loading screen, `{"selector": "<its element>", "done": "<selector it matches once loaded>"}`, waited for in every frame that has it; without it, the webview showing (and `ready`) is enough
- `viewer` (`{"width": …, "height": …}`) and `sidebarWidth`: the sizes, 1280x760 and 300 by default

### Adding automation to an extension

Neither this skill nor its script changes. In the extension's folder:

1. `skills/screenshots.json`, with the samples it names
2. the `screenshots` entry in the `scripts` of its `package.json`, exactly `"screenshots": "node ../.claude/skills/screenshots/scripts/screenshots.mjs"`: added when missing, corrected when it runs something else
3. neither `sandbox/` nor `skills/` in the `files` list of its `package.json` (the extensions use that list, never a `.vscodeignore`), so that its package holds neither; checked with `npx @vscode/vsce ls`

Whenever this skill runs for an automated extension, check 2 and 3 too, and fix what is missing.

## When it applies

When a change alters anything visible in a screenshot of an extension's `README.md`, every affected screenshot is updated too, after asking the user. Each one is updated the way it was made: for an automated extension, in every profile of its entry, from the same sample file.

## Steps

The prompts come at the end of the request, right after the report of what was done, before the sandbox question and the commit prompt (see `AGENTS.md`).

1. Affected screenshots: for each extension changed, those whose image shows what changed, the extension's `skills/screenshots.json` looked for to know whether it takes them automatically. Those of an automated extension are grouped by file type (an entry of its `screenshots.json`); the others are listed as out of date in the report and get no prompt
2. One prompt per affected file type, one after the other: whether to update its screenshots, with the answers "Yes" / "No, exit here" / "Show me" (plus the free-text Other), the question itself naming every screenshot that would be updated (e.g. `screenshot-<name>-light.png`, `screenshot-<name>-dark.png`) and the command that updates them (`node .claude/skills/screenshots/scripts/screenshots.mjs --root <ext> --update <name>`). Nothing is captured while the prompts go on: each approved file type is set aside, and all of them are updated together after the last prompt (step 4)
   - "Yes": the file type is set aside for the batch update, then on to the next file type
   - "No, exit here": stop there: no prompt for the other file types (those already set aside are still updated, step 4), no sandbox question, no commit command, no commit prompt
   - "Show me": step 3
3. Show me: open the window as the screenshot will be, in one profile only: the one matching the user's current VS Code theme, read from `workbench.colorTheme` in the user's settings (`~/.config/Code/User/settings.json`); a dark theme user gets only the dark profile, a light theme user only the light one, and an entry with a single profile shows that one. Run `npm run build` in `<ext>/`, then `node .claude/skills/screenshots/scripts/screenshots.mjs --root <ext> --show <name>-<profile>` in the background, and tell the user to close the window when done. Once it is closed, ask whether the user is satisfied, with the answers "Happy, let's take the screenshot" / "Happy but no screenshot yet, exit here" / "Not happy, exit here":
   - "Happy, let's take the screenshot": as for "Yes" (set aside), then on to the next file type
   - "Happy but no screenshot yet, exit here" or "Not happy, exit here": stop there, as for "No, exit here"
4. Batch update, after the last file type (or an answer that exits), when any file type was set aside: say explicitly which screenshots (every profile, e.g. light and dark) are about to be updated, update them in one run per extension (`npm run build` in `<ext>/`, then `node .claude/skills/screenshots/scripts/screenshots.mjs --root <ext> --update <name> <name>…`), then look at each image it replaced (open it with the Read tool) and say what it shows. An image that looks wrong is reported, not committed silently
5. Then, unless an answer exited: back to `AGENTS.md`'s results message, the sandbox question, then the commit command(s) and the commit prompt, their commands covering the new images. The screenshot prompts do not count as questions left open: the commit prompt still follows them
