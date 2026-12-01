# Extensions for Visual Studio Code

[![Workflow Status](https://github.com/JayBeeDe/vscode_extensions/actions/workflows/publish-to-marketplace.yml/badge.svg)](https://github.com/JayBeeDe/vscode_extensions/actions)

This repo contains some vscode extensions & themes:

|Type|Web Compatible|Name|Description|
|:---:|:---:|:---:|:---:|
|Theme|:white_check_mark:|[Custom Accentuation Color Dark High Contrast](./cacdhc/)|Default Dark High Contrast Theme with customizable accentuation color|
|Extension|:white_check_mark:|[foss-office](./fo/)|Open, view and edit Word, Excel, CSV, PowerPoint, PDF, ePub, Parquet, XMind and Markdown files in VS Code|
|Extension|:x:|[Git View Online](./gvo/)|Extension to open or copy the URL to the file of a Git-based Web platform such as GitHub, GitLab, Bitbucket, Forgejo, no matter whether public/private, self hosted/on premise|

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
