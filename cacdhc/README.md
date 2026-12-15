# Custom Accentuation Color Dark High Contrast (CACDHC)

<p align="center">
  <img src="images/logo.png" title="Custom Accentuation Color Dark High Contrast (CACDHC)" alt="Custom Accentuation Color Dark High Contrast (CACDHC): VS Code dark high contrast theme with a custom accent color" width="256" height="256" />
</p>

<p align="center">
  <b>VS Code's Dark High Contrast theme, with the accent color of your choice.</b><br>
  Free and open source software.
</p>

Custom Accentuation Color Dark High Contrast (CACDHC) is a free, open-source (GPL-3.0) color theme for Visual Studio Code, VSCodium and vscode.dev. It is VS Code's Dark High Contrast theme, black background and all, where the focus outlines and borders (tabs, panels, inputs, buttons, widgets, the active line) take one accent color you choose: a preset such as yellow, cyan, orange or red, or any hexadecimal color.

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=JayBeeDe.custom-accentuation-color-dark-high-contrast" title="Get it on the VS Code Marketplace"><img src="../.github/images/get-it-on-marketplace.png" alt="Get it on the VS Code Marketplace" width="280" height="64" /></a>
  <a href="https://open-vsx.org/extension/JayBeeDe/custom-accentuation-color-dark-high-contrast" title="Get it on the Open VSX Registry"><img src="../.github/images/get-it-on-openvsx.png" alt="Get it on the Open VSX Registry" width="280" height="64" /></a>
</p>

<p align="center">
  <img src="images/screenshot-stacked.png" title="Screenshots" alt="VS Code in the Custom Accentuation Color Dark High Contrast theme, with gold, cyan, brown, gray and orange accent colors" />
</p>

## Presentation

### Why Custom Accentuation Color Dark High Contrast

- **High contrast, your color.** Pure black background, white text, and every border and focus outline in the one color you pick, for better readability, low vision or simply taste.
- **Any color.** 18 presets, or any hexadecimal code (`#ffff00`, `#ff0`, with transparency too).
- **Live.** The new color applies right away, without reloading the window.
- **In your language.** The command, the setting and the messages follow VS Code's display language: English, Chinese, Japanese, Russian, German, French, Spanish or Portuguese ([Languages](#languages)).
- **Everywhere.** Works in VS Code, in VSCodium (from the Open VSX Registry) and in [vscode.dev](https://vscode.dev).
- **Free.** Released under the [GPL-3.0](LICENSE): no paid tier, no account, no telemetry.

Questions? See the [FAQ](#faq).

## Quick start

### Installation

- In vscode: &nbsp;&nbsp;&nbsp;&nbsp;`ext install JayBeeDe.custom-accentuation-color-dark-high-contrast`
- In the shell: &nbsp;`code --install-extension JayBeeDe.custom-accentuation-color-dark-high-contrast` (`codium` for VSCodium)

Then select it: **Preferences: Color Theme** in the command palette, then **Custom Accentuation Color Dark High Contrast**.

### Configuration

The accent color is the `cacdhc.accentuationColor` setting (yellow, `#ffff00`, by default). There are 2 ways to change it:

- in the VS Code settings,
- with the `Change Accentuation Color` command.

The new color applies right away, without reloading the window, in VS Code for the desktop as in VS Code for the web.

#### In the VS Code settings

Set `cacdhc.accentuationColor` to a hexadecimal code (`#ffff00`, `#ff0`) or to one of the color names: blue, brown, cyan, gold, gray, green, magenta, maroon, navy, olive, orange, pink, purple, red, silver, teal, white, yellow. A wrong value is reported and replaced by the default.

The extension writes the color into your `workbench.colorCustomizations` setting, under the `[Custom Accentuation Color Dark High Contrast]` key: it applies to this theme only, and your other customizations are kept. To remove it after uninstalling the extension, delete that key from your settings.

#### With the command

Search for `Change Accentuation Color` in the command palette

<p align="center">
  <img src="images/screenshot-1.png" title="Change Accentuation Color" alt="Change Accentuation Color" />
</p>

Then choose a predefined color...

<p align="center">
  <img src="images/screenshot-2.png" title="Change the accentuation color" alt="Change the accentuation color: the preset colors, then custom" />
</p>

...or custom, and enter a hexadecimal color code.

<p align="center">
  <img src="images/screenshot-3.png" title="Enter the custom accentuation color" alt="Enter the custom accentuation color" />
</p>

### Languages

The command, the setting's description and the messages follow VS Code's display language: English, Chinese, Japanese, Russian, German, French, Spanish and Portuguese. A regional variant gets its language's texts: Portuguese ones for Brazil and Portugal alike, Chinese ones in simplified characters, also for traditional Chinese. Any other language shows English. To change it, run **Configure Display Language** from the command palette.

The color names are translated in the command's color list and in its notification. In the setting, they stay in English (yellow, cyan...): they are the values it accepts, whatever the display language, as listed in [In the VS Code settings](#in-the-vs-code-settings). So does the theme's name, which is also the key of its entry in `workbench.colorCustomizations`.

## Development Guide

### Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [VS Code](https://code.visualstudio.com/) 1.67+

### Getting started

```bash
git clone https://github.com/JayBeeDe/vscode_extensions.git
cd vscode_extensions/cacdhc
npm install
```

### Development

```bash
npm run desktop  # builds, then opens a VS Code window with the extension loaded
npm run web      # builds, then opens VS Code for the Web with the extension loaded
```

### Translations

The texts live in [`i18n/`](i18n/), one file per language named after its code without region (`pt.json` for every Portuguese), `en.json` complete and the others holding what they translate (a missing text shows English):

- `messages`: the notifications, the color list and the input box of the command, read by `msg('key', { … })` in the code ([`i18n.js`](i18n.js)); `colors` holds the names of the presets, one per key of `colors` in `extension.js`, whose keys stay the English names the setting accepts
- `manifest`: the command title and the setting of `package.json`, written there as `%key%`; `npm run build` turns this section into the `package.nls*.json` files VS Code reads (generated by the `translations` skill's script, never edited)

A new text goes in `en.json` and in every other language. `npm run i18n:check` checks them against English (the same keys, the same `{placeholders}`), checks that every key is used and every key used exists, and lists what each language is missing: it is the check of the repository's `translations` skill ([`.claude/skills/translations/`](../.claude/skills/translations/SKILL.md)), configured by [`skills/translations.json`](skills/translations.json).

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

### How do I change the accent color of VS Code's high contrast theme?

Install this theme, select it (**Preferences: Color Theme**), then run **Change Accentuation Color** from the command palette and pick a color, or set `cacdhc.accentuationColor` in your settings ([Configuration](#configuration)).

### What takes the accent color?

The borders and focus outlines of the whole window: the focused element, tabs, panels, the side bar, the status bar, inputs, buttons, dropdowns, menus, notifications, hovers and other widgets, the current line, find matches, bracket matches, and the notebook cells. The background stays black and the text white.

### How is it different from the built-in Dark High Contrast theme?

It is the same high contrast base, but where the built-in theme uses fixed border colors, this one uses the color you choose for all of them.

### Do I have to reload VS Code after changing the color?

No: it applies right away.

### Does it work in VSCodium and vscode.dev?

Yes. It is published on the [Open VSX Registry](https://open-vsx.org/extension/JayBeeDe/custom-accentuation-color-dark-high-contrast), which VSCodium uses, as well as on the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=JayBeeDe.custom-accentuation-color-dark-high-contrast), and it works in [vscode.dev](https://vscode.dev).

### What does it change in my settings?

Two settings: `cacdhc.accentuationColor`, the color, and a `[Custom Accentuation Color Dark High Contrast]` entry in `workbench.colorCustomizations`, which applies to this theme only. Your other color customizations are kept.

### Is it available in my language?

In English, Chinese, Japanese, Russian, German, French, Spanish and Portuguese, following VS Code's display language ([Languages](#languages)). Another language shows English; to add yours, see [Translations](#translations).

### Is it free?

Yes: no paid tier, no account, no telemetry. Its license, the [GPL-3.0](LICENSE), keeps it and its forks open source.

## License

Custom Accentuation Color Dark High Contrast is free software, released under the [GNU General Public License v3.0 or later](LICENSE) (`GPL-3.0-or-later`).
