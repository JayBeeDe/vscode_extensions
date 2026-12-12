const vscode = require("vscode");

const themeLabel = "Custom Accentuation Color Dark High Contrast";
const themeScope = `[${themeLabel}]`;
const colorCustomizationsSetting = "workbench.colorCustomizations";
const configPropertyName = "cacdhc.accentuationColor";
const commandName = "extension.changeAccentuationColor";
const regexHexadecimalColor = /^#?([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const customLabel = "custom";

// presets shown by the command (black is left out: it would be invisible on the black background)
const colors = {
    "blue": "#0000ff",
    "brown": "#a52a2a",
    "cyan": "#00ffff",
    "gold": "#ffd700",
    "gray": "#808080",
    "green": "#00ff00",
    "magenta": "#ff00ff",
    "maroon": "#800000",
    "navy": "#000080",
    "olive": "#808000",
    "orange": "#ffa500",
    "pink": "#ffc0cb",
    "purple": "#800080",
    "red": "#ff0000",
    "silver": "#c0c0c0",
    "teal": "#008080",
    "white": "#ffffff",
    "yellow": "#ffff00"
};

// theme colors that take the accent color
const itemsToUpdate = [
    "activityBar.activeBorder",
    "activityBar.activeFocusBorder",
    "activityBar.border",
    "activityBar.dropBorder",
    "button.border",
    "checkbox.border",
    "contrastActiveBorder",
    "contrastBorder",
    "debugExceptionWidget.border",
    "debugToolBar.border",
    "diffEditor.border",
    "dropdown.border",
    "editor.findMatchBorder",
    "editor.findMatchHighlightBorder",
    "editor.findRangeHighlightBorder",
    "editor.lineHighlightBorder",
    "editor.rangeHighlightBorder",
    "editor.selectionHighlightBorder",
    "editor.snippetFinalTabstopHighlightBorder",
    "editor.snippetTabstopHighlightBorder",
    "editor.symbolHighlightBorder",
    "editor.wordHighlightBorder",
    "editor.wordHighlightStrongBorder",
    "editorBracketMatch.border",
    "editorCommentsWidget.resolvedBorder",
    "editorCommentsWidget.unresolvedBorder",
    "editorError.border",
    "editorGhostText.border",
    "editorGroup.border",
    "editorGroup.dropIntoPromptBorder",
    "editorGroup.focusedEmptyBorder",
    "editorGroupHeader.border",
    "editorGroupHeader.tabsBorder",
    "editorHint.border",
    "editorHoverWidget.border",
    "editorInfo.border",
    "editorOverviewRuler.border",
    "editorSuggestWidget.border",
    "editorUnicodeHighlight.border",
    "editorUnnecessaryCode.border",
    "editorWarning.border",
    "editorWidget.border",
    "editorWidget.resizeBorder",
    "focusBorder",
    "input.border",
    "inputOption.activeBorder",
    "inputValidation.errorBorder",
    "inputValidation.infoBorder",
    "inputValidation.warningBorder",
    "interactive.activeCodeBorder",
    "interactive.inactiveCodeBorder",
    "keybindingLabel.border",
    "keybindingLabel.bottomBorder",
    "list.filterMatchBorder",
    "menu.border",
    "menu.selectionBorder",
    "menubar.selectionBorder",
    "merge.border",
    "notebook.focusedCellBorder",
    "notebook.focusedEditorBorder",
    "notebook.inactiveFocusedCellBorder",
    "notebook.inactiveSelectedCellBorder",
    "notebook.selectedCellBorder",
    "notificationCenter.border",
    "notifications.border",
    "notificationToast.border",
    "panel.border",
    "panel.dropBorder",
    "panelInput.border",
    "panelSection.border",
    "panelSectionHeader.border",
    "panelTitle.activeBorder",
    "peekView.border",
    "peekViewEditor.matchHighlightBorder",
    "pickerGroup.border",
    "sash.hoverBorder",
    "scm.providerBorder",
    "searchEditor.findMatchBorder",
    "searchEditor.textInputBorder",
    "settings.checkboxBorder",
    "settings.dropdownBorder",
    "settings.dropdownListBorder",
    "settings.focusedRowBorder",
    "settings.headerBorder",
    "settings.numberInputBorder",
    "settings.sashBorder",
    "settings.textInputBorder",
    "sideBar.border",
    "sideBarSectionHeader.border",
    "sideBySideEditor.horizontalBorder",
    "sideBySideEditor.verticalBorder",
    "statusBar.border",
    "statusBar.debuggingBorder",
    "statusBar.focusBorder",
    "statusBar.noFolderBorder",
    "statusBarItem.focusBorder",
    "tab.activeBorder",
    "tab.activeBorderTop",
    "tab.activeModifiedBorder",
    "tab.border",
    "tab.hoverBorder",
    "tab.inactiveModifiedBorder",
    "tab.lastPinnedBorder",
    "tab.unfocusedActiveBorder",
    "tab.unfocusedActiveModifiedBorder",
    "tab.unfocusedHoverBorder",
    "tab.unfocusedInactiveModifiedBorder",
    "terminal.border",
    "terminal.findMatchBorder",
    "terminal.findMatchHighlightBorder",
    "terminal.tab.activeBorder",
    "testing.peekBorder",
    "textBlockQuote.border",
    "titleBar.border",
    "tree.tableColumnsBorder",
    "window.activeBorder",
    "window.inactiveBorder"
];

// turns a preset name or a hexadecimal code (with or without #) into a lowercase "#rrggbb"-like code
// returns undefined if the value is neither
function normalizeColor(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const color = value.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(colors, color)) {
        return colors[color];
    }
    if (regexHexadecimalColor.test(color)) {
        return color.startsWith("#") ? color : `#${color}`;
    }
    return undefined;
}

// preset name of a color, or custom
function colorName(colorHex) {
    const entry = Object.entries(colors).find(([, value]) => value === colorHex);
    return entry ? entry[0] : customLabel;
}

function getDefaultColor() {
    return normalizeColor(vscode.workspace.getConfiguration().inspect(configPropertyName).defaultValue);
}

// the accent color from the setting; a wrong value is reported, reset, and replaced by the default
async function getAccentColor() {
    const config = vscode.workspace.getConfiguration();
    const value = config.get(configPropertyName);
    const color = normalizeColor(value);
    if (color) {
        return color;
    }
    const defaultColor = getDefaultColor();
    vscode.window.showErrorMessage(`Wrong accentuation color "${value}" in ${configPropertyName}: it must be a hexadecimal color or one of ${Object.keys(colors).join(", ")}. Using ${defaultColor} instead.`);
    const inspected = config.inspect(configPropertyName);
    if (inspected.globalValue !== undefined && !normalizeColor(inspected.globalValue)) {
        await config.update(configPropertyName, undefined, vscode.ConfigurationTarget.Global);
    }
    return defaultColor;
}

// writes the accent color into the user's workbench.colorCustomizations, scoped to this theme only,
// keeping every other customization of the user
// returns whether something changed
async function applyAccentColor(colorHex) {
    const config = vscode.workspace.getConfiguration();
    const customizations = config.inspect(colorCustomizationsSetting).globalValue || {};
    const themeCustomizations = customizations[themeScope] || {};
    if (itemsToUpdate.every(item => themeCustomizations[item] === colorHex)) {
        return false;
    }
    const updatedThemeCustomizations = { ...themeCustomizations };
    itemsToUpdate.forEach(item => {
        updatedThemeCustomizations[item] = colorHex;
    });
    await config.update(colorCustomizationsSetting, { ...customizations, [themeScope]: updatedThemeCustomizations }, vscode.ConfigurationTarget.Global);
    return true;
}

async function updateAccentColor({ notify }) {
    const colorHex = await getAccentColor();
    try {
        if (await applyAccentColor(colorHex) && notify) {
            vscode.window.showInformationMessage(`Accentuation color changed to ${colorHex} (${colorName(colorHex)})`);
        }
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to apply the accentuation color: ${error.message}`);
    }
}

// wizard to change the setting: a preset, or custom for any hexadecimal code
async function changeAccentuationColor() {
    const current = normalizeColor(vscode.workspace.getConfiguration().get(configPropertyName)) || getDefaultColor();
    const options = Object.keys(colors).sort().map(name => ({
        label: name,
        description: colors[name].toUpperCase() + (colors[name] === current ? " (current)" : "")
    }));
    options.push({
        label: customLabel,
        description: colorName(current) === customLabel ? `${current.toUpperCase()} (current)` : "any hexadecimal color"
    });
    const selected = await vscode.window.showQuickPick(options, {
        matchOnDescription: true,
        placeHolder: "Choose a color",
        title: "Change the accentuation color"
    });
    if (!selected) {
        return;
    }
    let color = colors[selected.label];
    if (selected.label === customLabel) {
        const value = await vscode.window.showInputBox({
            title: "Enter the custom accentuation color",
            prompt: "A hexadecimal color, for example #ffff00",
            placeHolder: "#rrggbb",
            value: current,
            valueSelection: [1, current.length],
            validateInput: input => normalizeColor(input) ? undefined : "Enter a hexadecimal color such as #ffff00 or #ff0"
        });
        color = normalizeColor(value);
    }
    if (color) {
        await vscode.workspace.getConfiguration().update(configPropertyName, color, vscode.ConfigurationTarget.Global);
    }
}

async function activate(context) {
    context.subscriptions.push(vscode.commands.registerCommand(commandName, changeAccentuationColor));
    context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
        if (event.affectsConfiguration(configPropertyName)) {
            updateAccentColor({ notify: true });
        }
    }));
    // applied at every startup, so the setting wins even after an update of the extension
    await updateAccentColor({ notify: false });
}

function deactivate() { }

module.exports = {
    activate,
    deactivate,
    // for tests
    normalizeColor,
    itemsToUpdate,
    themeScope
};
