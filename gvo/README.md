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

`gitViewOnline.providers` is an array of Regexp used to transform the remote URL of the repository to the URL of the Git-based Web platform

This setting has the following value by default:

```json
[
  {
    "remoteUrl": "^(git@|https://)(github\\.com)(:|/)(.*)(\\.git)$",
    "baseUrl": "https://$2",
    "repoPath": "$4",
    "repoType": "GitHub"
  }
]
```

Suppose the remote URL is `git@github.com:JayBeeDe/vscode_extensions.git`, as `git remote get-url origin` would show it. Extension will find that the `remoteUrl` matches and will apply the `baseUrl` regex to replace with. As `baseUrl`, `repoPath` is a replacement regexp from the `remoteUrl` search regexp.
