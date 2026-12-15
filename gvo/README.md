# Git View Online (GVO)

<p align="center">
  <img src="images/logo.png" title="Git View Online (GVO)" alt="Git View Online (GVO)" width="256" height="256" />
</p>

<p align="center">
  <b>Open or copy the web URL of a file on its Git platform: GitHub, GitLab, Bitbucket or Forgejo, public or private, hosted or self-hosted.</b><br>
  Free and open source software.
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=JayBeeDe.git-view-online" title="Get it on the VS Code Marketplace"><img src="../.github/images/get-it-on-marketplace.png" alt="Get it on the VS Code Marketplace" width="280" height="64" /></a>
  &nbsp;
  <a href="https://open-vsx.org/extension/JayBeeDe/git-view-online" title="Get it on the Open VSX Registry"><img src="../.github/images/get-it-on-openvsx.png" alt="Get it on the Open VSX Registry" width="280" height="64" /></a>
</p>

<p align="center">
  <img src="images/screenshots.png" title="Screenshots" alt="Screenshots" />
</p>

## Installation

* In vscode: &nbsp;&nbsp;&nbsp;&nbsp;`ext install JayBeeDe.git-view-online`

* In the shell: &nbsp;`code --install-extension JayBeeDe.git-view-online`

## Configuration

This extension can perform 2 different commands.

|Command|Description|
|:---:|:---:|
|`gitViewOnline.copyUrl`|Copy the URL that targets a file of a Git-based Web platform|
|`gitViewOnline.openUrl`|Open the URL target to the file of a Git-based Web platform|

There are multiple ways to trigger those 2 commands:

- from the command palette
- from a keyboard shortcut (see below)
- from the contextual menu (right click) of the explorer view

If applicable, the extension will also target the selected line(s)

The link targets the branch as it is named on the remote: the upstream branch the current branch tracks, on that upstream's remote (else `origin`, else the first remote). A warning is shown when the branch has no upstream, or has commits not pushed yet, as the link may then not work.

### Where it works

The extension doesn't run any `git` command: it reads the repository from VS Code, so it also works in VS Code for the web.

|Where|Git information read from|
|---|---|
|VS Code desktop, and remote windows (SSH, WSL, containers, Codespaces)|VS Code's built-in Git extension|
|[vscode.dev](https://vscode.dev) with a local folder opened, or desktop with the built-in Git extension turned off|The repository's `.git` folder|
|[github.dev](https://github.dev), or a GitHub repository opened in vscode.dev without cloning it|The GitHub repository being browsed, at the branch or commit being browsed, else at its default branch|

In VS Code for the web, a [worktree or submodule](https://git-scm.com/docs/gitrepository-layout) whose `.git` file points to an absolute path outside the opened folder can't be read.

### Keybindings

You can override the following default keybindings:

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

### Settings

Here is the list of the settings, their scopes and their default values:

|Scope|Name|Type|Default value|Description|
|:---:|:---:|:---:|:---:|---|
|`*`|`gitViewOnline.providers`|array of objects|See below|Custom Regexp to transform git remote URLs|
|`*`|`gitViewOnline.forceCommitHash`|boolean|`false`|If enabled, always use commit hashes rather than branch name|
|`*`|`gitViewOnline.strictLineSelection`|boolean|`false`|If enabled, text needs to be selected in order to target line(s)|
|`copyUrl`|`gitViewOnline.copyLinkNotify`|boolean|`true`|If enabled, a notification will be displayed when a link is copied to the clipboard|
|`copyUrl`|`gitViewOnline.copyLinkType`|string (enum)|`raw`|Link type format: raw, markdown, jira, html|
|`copyUrl`¹|`gitViewOnline.copyLinkTitleFormat`|string|`{{ filePath }} {% if lines == 1 %}line {{ line }} {% elif lines > 1 %}lines {{ lineStart }} to {{ lineStop }} {% endif %}{% if branch is defined %}{{ branch }} branch {% else %}{{ hashShort }} commit {% endif %}in {{ repoType }} repo {{ repoPath }}`|Jinja template to customize URL title.<br />You can use the following built-in variables: `filePath`, `dirName`, `fileName`, `repoPath`, `repoDir`, `repoName`, `repoType`, `branchOrCommit`, `hashLong`, `hashShort`, `branch`, `line`, `lines`, `lineStart`, `lineStop`, `baseUrl`, `url` |

__

¹ not applicable when `gitViewOnline.copyLinkType` set to `raw`

In a workspace that isn't trusted ([Restricted Mode](https://code.visualstudio.com/docs/editing/workspaces/workspace-trust)), the extension still works, but `gitViewOnline.providers` and `gitViewOnline.copyLinkTitleFormat` are read from your user settings only: the values a workspace sets for them (in its `.vscode/settings.json`) are ignored, since a template or a regular expression from a cloned repository could run code or freeze the extension. Trust the workspace to use them.

The `gitViewOnline.gitPath` setting is no longer used: the extension reads git information from VS Code (see [Where it works](#where-it-works)).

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
