# Extensions for Visual Studio Code

[![Workflow Status](https://github.com/JayBeeDe/vscode_extensions/actions/workflows/publish-to-marketplace.yml/badge.svg)](https://github.com/JayBeeDe/vscode_extensions/actions)

This repo contains Visual Studio Code extensions and themes, also published on Open VSX for VSCodium:

|Type|Web Compatible|Name|Description|
|:---:|:---:|:---:|:---:|
|Theme|:white_check_mark:|[Custom Accentuation Color Dark High Contrast](./cacdhc/)|VS Code's Dark High Contrast theme with the accent color of your choice: pick a preset or any hex color, applied live, also in vscode.dev. On the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=JayBeeDe.custom-accentuation-color-dark-high-contrast) and [Open VSX](https://open-vsx.org/extension/JayBeeDe/custom-accentuation-color-dark-high-contrast).|
|Extension|:white_check_mark:|[foss-mermaid](./fm/)|Visual, drag-and-drop editor for Mermaid diagrams (`.mmd`, `.mermaid`): edit on the canvas or as text, both in sync, and export to SVG or PNG, also in vscode.dev. Free, open-source and fully offline, no telemetry. On the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=JayBeeDe.foss-mermaid) and [Open VSX](https://open-vsx.org/extension/JayBeeDe/foss-mermaid).|
|Extension|:white_check_mark:|[foss-office](./fo/)|Free, open-source, offline office extension: open Word, Excel, CSV, PowerPoint, PDF, ePub, Parquet, XMind and Markdown files in VS Code, and edit most of them. On the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=JayBeeDe.foss-office) and [Open VSX](https://open-vsx.org/extension/JayBeeDe/foss-office).|
|Extension|:white_check_mark:|[Git View Online](./gvo/)|Open or copy the web URL of a file and its selected lines on GitHub, GitLab, Bitbucket or Forgejo, public or private, hosted or self-hosted: a raw URL or a Markdown, Jira or HTML link, also in vscode.dev and github.dev. Free and open source, no telemetry. On the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=JayBeeDe.git-view-online) and [Open VSX](https://open-vsx.org/extension/JayBeeDe/git-view-online).|

## Development

### Change directory to extension subfolder: Example for [Custom Accentuation Color Dark High Contrast](./cacdhc/)

```bash
cd cacdhc
```

### Run desktop version

```bash
npm run desktop
```

### Run web version (only applicable if extension is compatible)

```bash
npm run web
```
