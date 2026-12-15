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

### Is it free?

Yes: no paid tier, no account, no telemetry. Its license, the [GPL-3.0](LICENSE), keeps it and its forks open source.

## License

Custom Accentuation Color Dark High Contrast is free software, released under the [GNU General Public License v3.0 or later](LICENSE) (`GPL-3.0-or-later`).
