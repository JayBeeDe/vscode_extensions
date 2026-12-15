# Git View Online (GVO)

<p align="center">
  <img src="images/logo.png" title="Git View Online (GVO)" alt="Git View Online (GVO): open or copy the GitHub, GitLab, Bitbucket or Forgejo URL of a file from VS Code" width="256" height="256" />
</p>

<p align="center">
  <b>Open or copy the web URL of a file on its Git platform: GitHub, GitLab, Bitbucket or Forgejo, public or private, hosted or self-hosted.</b><br>
  Free and open source software: no paid tier, no account, no telemetry.
</p>

Git View Online (GVO) is a free, open-source (GPL-3.0) extension for Visual Studio Code, VSCodium and vscode.dev. From a file in the editor or the Explorer, it opens the file on GitHub, GitLab, Bitbucket or Forgejo in your browser, or copies its link, pointing at the lines you selected, as a raw URL or as a Markdown, Jira or HTML link.

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=JayBeeDe.git-view-online" title="Get it on the VS Code Marketplace"><img src="../.github/images/get-it-on-marketplace.png" alt="Get it on the VS Code Marketplace" width="280" height="64" /></a>
  <a href="https://open-vsx.org/extension/JayBeeDe/git-view-online" title="Get it on the Open VSX Registry"><img src="../.github/images/get-it-on-openvsx.png" alt="Get it on the Open VSX Registry" width="280" height="64" /></a>
</p>

## Presentation

### Why Git View Online

- **One shortcut to the web page.** `Ctrl+B` opens the file on its Git platform, `Ctrl+Shift+B` copies its link: no more browsing the repository to find the file you have open.
- **The lines you are looking at.** The link points at the selected lines (`#L10-L20`), or at the line of the cursor, ready to paste in a review, a ticket or a chat.
- **A link ready to paste.** Copy a raw URL, or a Markdown, Jira or HTML link whose title you choose with a template.
- **Every platform.** github.com, gitlab.com, bitbucket.org and codeberg.org work out of the box, from any form of remote URL (SSH, HTTPS, with or without `.git`). GitHub Enterprise, self-hosted GitLab, Bitbucket Server and Forgejo or Gitea servers take one setting ([Providers](#providers)).
- **The right branch.** The link targets the branch as it is named on the remote, or a commit hash if you prefer, and warns you when what you see isn't pushed yet.
- **Everywhere.** No `git` command is run: it works in VS Code, in remote windows (SSH, WSL, containers, Codespaces), in VSCodium and in [vscode.dev](https://vscode.dev) and [github.dev](https://github.dev) ([Where it works](#where-it-works)).
- **In your language.** Commands, settings and messages follow VS Code's display language: English, Chinese, Japanese, Russian, German, French, Spanish or Portuguese ([Languages](#languages)).
- **Private and free.** No telemetry, no network access of its own ([Privacy and workspace trust](#privacy-and-workspace-trust)). Released under the [GPL-3.0](LICENSE).

Questions? See the [FAQ](#faq).

### Screenshots

<p align="center">
  <img src="images/screenshots.png" title="Screenshots" alt="The Explorer's context menu with Open Git View Online (Ctrl+B) and Copy Git View Online URL to Clipboard (Ctrl+Shift+B), and the notification of a raw URL copied to the clipboard, with its Open URL button" />
</p>

The Explorer's context menu with the two commands, and the notification shown once a link is copied, with its **Open URL** button.

## Quick start

### Installation

- In vscode: &nbsp;&nbsp;&nbsp;&nbsp;`ext install JayBeeDe.git-view-online`
- In the shell: &nbsp;`code --install-extension JayBeeDe.git-view-online` (`codium` for VSCodium)

Then, in a file of a Git repository whose remote is on GitHub, GitLab, Bitbucket or Codeberg, press `Ctrl+B` to open it in your browser.

### Commands

|Command|What it does|
|---|---|
|**Open Git View Online** (`gitViewOnline.openUrl`)|Opens the file on its Git platform, in your browser|
|**Copy Git View Online URL to Clipboard** (`gitViewOnline.copyUrl`)|Copies the link of the file, in the format of `gitViewOnline.copyLinkType`, then shows a notification with an **Open URL** button|

The commands are named here in English: VS Code shows them in its display language ([Languages](#languages)), for instance **Git View Online-URL in die Zwischenablage kopieren** in German. Their identifiers (`gitViewOnline.openUrl`) don't change.

Each command can be run:

- from the command palette
- with its keyboard shortcut ([Keyboard shortcuts](#keyboard-shortcuts))
- from the context menu (right click) of a file in the Explorer

What the link points at:

- **The lines**: from a text editor, the selected lines (a selection of whole lines ends on its last line, not on the next one). With nothing selected, the line of the cursor, or with several cursors, the lines from the first one to the last one; `gitViewOnline.strictLineSelection` turns this off. From the Explorer, the whole file, unless it is the file of the active editor.
- **The branch**: the branch as it is named on the remote, the upstream branch the current branch tracks, on that upstream's remote (else `origin`, else the first remote). A warning is shown when the branch has no upstream, or has commits not pushed yet, as the link may then not work. With a detached HEAD, or with `gitViewOnline.forceCommitHash`, the link targets the commit instead.

### Where it works

The extension doesn't run any `git` command: it reads the repository from VS Code, so it also works in VS Code for the web.

|Where|Git information read from|
|---|---|
|VS Code desktop, and remote windows (SSH, WSL, containers, Codespaces)|VS Code's built-in Git extension|
|[vscode.dev](https://vscode.dev) with a local folder opened, or desktop with the built-in Git extension turned off|The repository's `.git` folder|
|[github.dev](https://github.dev), or a GitHub repository opened in vscode.dev without cloning it|The GitHub repository being browsed, at the branch or commit being browsed, else at its default branch|

In VS Code for the web, a [worktree or submodule](https://git-scm.com/docs/gitrepository-layout) whose `.git` file points to an absolute path outside the opened folder can't be read.

### Languages

The commands, settings and messages follow VS Code's display language: English, Chinese, Japanese, Russian, German, French, Spanish and Portuguese. A regional variant gets its language's texts: Portuguese ones for Brazil and Portugal alike, Chinese ones in simplified characters, also for traditional Chinese. Any other language shows English. To change it, run **Configure Display Language** from the command palette.

The setting names and values, the link formats (`raw`, `markdown`...) and the variables of the templates stay in English, as they are written in `settings.json`.

### Configuration

All settings are under `gitViewOnline.` in VS Code's Settings editor (search for "Git View Online").

|Command|Setting|Default|Values|Description|
|---|---|---|---|---|
|Both|`gitViewOnline.providers`|github.com, gitlab.com, bitbucket.org and codeberg.org|array of objects|How to turn the remote URL of the repository into the URL of its web platform: see [Providers](#providers)|
|Both|`gitViewOnline.forceCommitHash`|`false`|`true`, `false`|Always target the commit hash rather than the branch name, for a link that keeps showing the same content|
|Both|`gitViewOnline.strictLineSelection`|`false`|`true`, `false`|Target lines only when text is selected: with nothing selected, the link targets the whole file rather than the line of the cursor|
|Copy|`gitViewOnline.copyLinkNotify`|`true`|`true`, `false`|Show a notification, with an **Open URL** button, when a link is copied|
|Copy|`gitViewOnline.copyLinkType`|`"raw"`|`raw`, `markdown`, `jira`, `html`|Format of the copied link: see [Link formats](#link-formats)|
|Copy|`gitViewOnline.copyLinkTitleFormat`|see [Link formats](#link-formats)|a template|Title of the copied link, for every format but `raw`|

The `gitViewOnline.gitPath` setting is no longer used: the extension reads git information from VS Code (see [Where it works](#where-it-works)).

#### Link formats

`gitViewOnline.copyLinkType` sets what **Copy Git View Online URL to Clipboard** copies:

|Value|Copied|
|---|---|
|`raw`|`https://github.com/owner/repo/blob/main/src/app.js#L10-L20`|
|`markdown`|`[title](https://github.com/…)`|
|`jira`|`[title\|https://github.com/…]`|
|`html`|`<a href='https://github.com/…'>title</a>`, with the URL and the title HTML-escaped|

The title is built by `gitViewOnline.copyLinkTitleFormat`, a [Jinja-like template](https://mozilla.github.io/nunjucks/templating.html) (nunjucks). By default:

```jinja
{{ filePath }} {% if lines == 1 %}line {{ line }} {% elif lines > 1 %}lines {{ lineStart }} to {{ lineStop }} {% endif %}{% if branch is defined %}{{ branch }} branch {% else %}{{ hashShort }} commit {% endif %}in {{ repoType }} repo {{ repoPath }}
```

which gives `src/app.js lines 10 to 20 main branch in GitHub repo owner/repo`. The template can use these variables:

|Variable|Example|
|---|---|
|`filePath`|`gvo/src/extension.js`|
|`dirName`|`gvo/src`|
|`fileName`|`extension.js`|
|`repoPath`|`JayBeeDe/vscode_extensions`|
|`repoDir`|`JayBeeDe`|
|`repoName`|`vscode_extensions` (from the remote URL, not the local folder)|
|`repoType`|`GitHub`|
|`branchOrCommit`|`main`, or the commit hash (see `gitViewOnline.forceCommitHash`)|
|`branch`|`main`, undefined when HEAD is detached|
|`hashLong`|`cc2c997f3910a86b8f0cadd604df2f5c37dd9916`|
|`hashShort`|`cc2c997`|
|`lines`|the number of line numbers in the link: `0`, `1` or `2`|
|`line`, `lineStart`|`10`, the first line|
|`lineStop`|`20`, the last line|
|`baseUrl`|`https://github.com`|
|`url`|the URL of the file|

#### Providers

`gitViewOnline.providers` is an array of Regexp used to transform the remote URL of the repository to the URL of the Git-based Web platform.

Each provider has 4 fields:

|Field|Description|
|---|---|
|`remoteUrl`|Regexp matched against the remote URL, as `git remote get-url origin` shows it|
|`baseUrl`|The address of the web platform, with `$1`, `$2`… for the groups captured by `remoteUrl`|
|`repoPath`|The path of the repository on the web platform (`<namespace>/<name>`), with the same `$1`, `$2`…|
|`repoType`|The platform, which gives the URL format: `GitHub` (also GitHub Enterprise), `GitLab` (gitlab.com or self-hosted), `Bitbucket` (Bitbucket Server or Data Center, self-hosted), `Bitbucket Cloud` (bitbucket.org), `Forgejo` (Forgejo or Gitea, e.g. codeberg.org)|

The extension comes with a provider for each of github.com, gitlab.com, bitbucket.org and codeberg.org. They match a remote URL with or without `.git` and a trailing `/`, in each of these forms: `git@github.com:owner/repo.git`, `https://github.com/owner/repo`, `https://user@github.com/owner/repo.git`, `ssh://git@github.com/owner/repo.git` (a port is allowed), `git://github.com/owner/repo.git`. This is the default value:

```json
[
  {
    "remoteUrl": "^(?:(?:https?|ssh|git)://(?:[^@/]+@)?github\\.com(?::\\d+)?/|(?:[^@/]+@)?github\\.com:)(.+?)(?:\\.git)?/?$",
    "baseUrl": "https://github.com",
    "repoPath": "$1",
    "repoType": "GitHub"
  },
  { "remoteUrl": "…same with gitlab\\.com…", "baseUrl": "https://gitlab.com", "repoPath": "$1", "repoType": "GitLab" },
  { "remoteUrl": "…same with bitbucket\\.org…", "baseUrl": "https://bitbucket.org", "repoPath": "$1", "repoType": "Bitbucket Cloud" },
  { "remoteUrl": "…same with codeberg\\.org…", "baseUrl": "https://codeberg.org", "repoPath": "$1", "repoType": "Forgejo" }
]
```

Suppose the remote URL is `git@github.com:JayBeeDe/vscode_extensions.git`. The first provider's `remoteUrl` matches it and captures `JayBeeDe/vscode_extensions` as `$1`, so `repoPath` is `JayBeeDe/vscode_extensions` and the file is opened on `https://github.com/JayBeeDe/vscode_extensions/blob/…`.

The providers you set are tried first, then these default ones: you don't need to repeat them. For a self-hosted platform, add your own, for example:

```json
"gitViewOnline.providers": [
  {
    "remoteUrl": "^(?:ssh://)?git@(gitlab\\.example\\.com)(?::\\d+)?[:/](.+?)(?:\\.git)?$",
    "baseUrl": "https://$1",
    "repoPath": "$2",
    "repoType": "GitLab"
  }
]
```

On Bitbucket Server, the project key is written in capitals in the URL, except a personal repository's (`~user`), which is kept as is.

### Keyboard shortcuts

|Shortcut|Command|When|
|---|---|---|
|`Ctrl+B`|**Open Git View Online**|A text editor has the focus|
|`Ctrl+Shift+B`|**Copy Git View Online URL to Clipboard**|A text editor has the focus|

They are `Ctrl` on macOS too. In a text editor, they take the place of VS Code's own `Ctrl+B` (**Toggle Primary Side Bar Visibility**) and `Ctrl+Shift+B` (**Run Build Task**). To change them, open VS Code's Keyboard Shortcuts editor and search for "Git View Online", or add to your `keybindings.json`:

```json
[
  {
    "command": "gitViewOnline.openUrl",
    "key": "ctrl+b",
    "when": "editorTextFocus"
  },
  {
    "command": "gitViewOnline.copyUrl",
    "key": "ctrl+shift+b",
    "when": "editorTextFocus"
  }
]
```

### Privacy and workspace trust

Git View Online has no telemetry, no analytics and no account, and doesn't connect to anything: it builds the URL from what VS Code knows of the repository (its remote, branch and commit), then opens it in your browser or copies it, only when you ask. Your browser then reaches the Git platform as for any other link, with your own sign-in for a private repository.

In a workspace that isn't trusted ([Restricted Mode](https://code.visualstudio.com/docs/editing/workspaces/workspace-trust)), the extension still works, but `gitViewOnline.providers` and `gitViewOnline.copyLinkTitleFormat` are read from your user settings only: the values a workspace sets for them (in its `.vscode/settings.json`) are ignored, since a template or a regular expression from a cloned repository could run code or freeze the extension. Trust the workspace to use them.

## Development Guide

### Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [VS Code](https://code.visualstudio.com/) 1.67+

### Getting started

```bash
git clone https://github.com/JayBeeDe/vscode_extensions.git
cd vscode_extensions/gvo
npm install
```

### Development

**Desktop extension**: builds, then opens a VS Code window with the extension loaded, on the folder you ran it from.

```bash
npm run desktop
```

**Web extension**: builds, then opens VS Code for the Web in a browser with the extension loaded.

```bash
npm run web
```

### Translations

The texts live in [`i18n/`](i18n/), one file per language named after its code without region (`pt.json` for every Portuguese), `en.json` complete and the others holding what they translate (a missing text shows English):

- `messages`: the notifications and errors, read by `msg('key', { … })` in the code, or `plural('key', { count, … })` for a text with a number, whose forms (`one`, `other`, and in some languages `few`, `many`) are under the key
- `manifest`: the command titles and settings of `package.json`, written there as `%key%`; `npm run build` turns this section into the `package.nls*.json` files VS Code reads (generated by the `translations` skill's script, never edited)

A new text goes in `en.json` and in every other language. `npm run i18n:check` checks them against English (the same keys, the same `{placeholders}`), checks that every key is used and every key used exists, and lists what each language is missing: it is the check of the repository's `translations` skill ([`.claude/skills/translations/`](../.claude/skills/translations/SKILL.md)), configured by [`skills/translations.json`](skills/translations.json), whose `exclude` lists the texts a language leaves in English on purpose.

Adding a language:

1. Create `i18n/<language>.json`, named after the language code without region (`it`, `pl`...), with the texts you translate.
2. Add it to `LANGUAGES` in [`i18n.js`](i18n.js).
3. If VS Code names it with a region only (as `pt-br`, `zh-cn`), add those names to `NLS_REGIONS` in the `translations` skill's [`translations.mjs`](../.claude/skills/translations/scripts/translations.mjs), for the manifest.

### Build & package

```bash
npm run build    # write package.nls*.json, then bundle into dist/extension.js
npm run package  # npm install, then create .vsix
```

## FAQ

### How do I get the GitHub link of a file or of a line from VS Code?

Select the lines, then press `Ctrl+Shift+B`: the link, ending with `#L10-L20`, is in your clipboard. `Ctrl+B` opens it in your browser instead. Both commands are also in the command palette and in the Explorer's context menu.

### Does it work with GitHub Enterprise, a self-hosted GitLab, Bitbucket Server or Gitea?

Yes: add a provider for your server, with its `repoType` (`GitHub`, `GitLab`, `Bitbucket`, `Forgejo` for Gitea too). See [Providers](#providers).

### Does it work with private repositories?

Yes. The extension only builds the URL; your browser opens it with your own sign-in on the Git platform.

### Why does it say "has no provider URL matching"?

(Or its translation in your display language.) The remote URL of the repository matches none of the providers: it is on a server other than github.com, gitlab.com, bitbucket.org or codeberg.org. Add a provider for it ([Providers](#providers)). The remote URL is shown in the message.

### Why does the link show an older version of the file, or a 404?

The link targets the branch on the remote: commits not pushed yet aren't there, and a file added since isn't either. The extension warns you when the branch has no upstream or commits not pushed. Push, then open the link again.

### Does it work in VSCodium and vscode.dev?

Yes. It is published on the [Open VSX Registry](https://open-vsx.org/extension/JayBeeDe/git-view-online), which VSCodium uses, as well as on the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=JayBeeDe.git-view-online), and it works in [vscode.dev](https://vscode.dev) and [github.dev](https://github.dev) ([Where it works](#where-it-works)).

### Is it available in my language?

In English, Chinese, Japanese, Russian, German, French, Spanish and Portuguese, following VS Code's display language ([Languages](#languages)). Another language shows English; to add yours, see [Translations](#translations).

### Is it free?

Yes: no paid tier, no account, no telemetry. Its license, the [GPL-3.0](LICENSE), keeps it and its forks open source.

## Credits

- Link title templates: [nunjucks](https://github.com/mozilla/nunjucks) (BSD-2-Clause)

## License

Git View Online is free software, released under the [GNU General Public License v3.0 or later](LICENSE) (`GPL-3.0-or-later`).
