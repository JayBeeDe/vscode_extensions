# Custom Accentuation Color Dark High Contrast (CACDHC)

<p align="center">
  <img src="images/logo.png" title="Custom Accentuation Color Dark High Contrast (CACDHC)" alt="Custom Accentuation Color Dark High Contrast (CACDHC)" width="256" height="256" />
</p>

<p align="center">
  <b>VS Code's Dark High Contrast theme, with the accent color of your choice.</b><br>
  Free and open source software.
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=JayBeeDe.custom-accentuation-color-dark-high-contrast" title="Get it on the VS Code Marketplace"><img src="../.github/images/get-it-on-marketplace.png" alt="Get it on the VS Code Marketplace" width="280" height="64" /></a>
  &nbsp;
  <a href="https://open-vsx.org/extension/JayBeeDe/custom-accentuation-color-dark-high-contrast" title="Get it on the Open VSX Registry"><img src="../.github/images/get-it-on-openvsx.png" alt="Get it on the Open VSX Registry" width="280" height="64" /></a>
</p>

<p align="center">
  <img src="images/screenshots.png" title="Screenshots" alt="Screenshots" />
</p>

You can customize between predefined colors or choose a custom hexadecimal code.

## Installation

* In vscode: &nbsp;&nbsp;&nbsp;&nbsp;`ext install JayBeeDe.custom-accentuation-color-dark-high-contrast`

* In the shell: &nbsp;`code --install-extension JayBeeDe.custom-accentuation-color-dark-high-contrast`

## Configuration

The accent color is the `cacdhc.accentuationColor` setting (yellow, `#ffff00`, by default). There are 2 ways to change it:

- in the VS Code settings,
- with the `Change Accentuation Color` command.

The new color applies right away, without reloading the window, in VS Code for the desktop as in VS Code for the web.

### In the VS Code settings

Set `cacdhc.accentuationColor` to a hexadecimal code (`#ffff00`, `#ff0`) or to one of the color names: blue, brown, cyan, gold, gray, green, magenta, maroon, navy, olive, orange, pink, purple, red, silver, teal, white, yellow. A wrong value is reported and replaced by the default.

The extension writes the color into your `workbench.colorCustomizations` setting, under the `[Custom Accentuation Color Dark High Contrast]` key: it applies to this theme only, and your other customizations are kept. To remove it after uninstalling the extension, delete that key from your settings.

### With the command

Search for `Change Accentuation Color` in the command palette

<p align="center">
  <img src="images/1.png" title="Change Accentuation Color" alt="Change Accentuation Color" />
</p>

Then choose a predefined color...

<p align="center">
  <img src="images/2.png" title="Enter the accentuation color" alt="Enter the accentuation color" />
</p>

...or custom, and enter a hexadecimal color code.

<p align="center">
  <img src="images/3.png" title="Enter the custom accentuation color" alt="Enter the custom accentuation color" />
</p>
