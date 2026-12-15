// The messages of the extension, in VS Code's display language: i18n/<language>.json, English
// complete, the other languages holding only what they translate (a missing key shows English).
// The manifest's strings (commands, settings) are in their `manifest` section, turned into the
// package.nls.<language>.json VS Code reads by the translations skill (`--nls`) at build time.
const vscode = require("vscode");

const LANGUAGES = {
    en: require("./i18n/en.json"),
    de: require("./i18n/de.json"),
    es: require("./i18n/es.json"),
    fr: require("./i18n/fr.json"),
    ja: require("./i18n/ja.json"),
    pt: require("./i18n/pt.json"),
    ru: require("./i18n/ru.json"),
    zh: require("./i18n/zh.json"),
};

/** A VS Code locale mapped to a language by dropping its region: `pt-br` gives `pt`, `zh-cn` gives `zh` */
function resolveLanguage(locale) {
    let candidate = (locale || "en").toLowerCase().replace(/_/g, "-");
    while (candidate) {
        if (candidate in LANGUAGES) return candidate;
        const index = candidate.lastIndexOf("-");
        if (index <= 0) break;
        candidate = candidate.substring(0, index);
    }
    return "en";
}

const language = resolveLanguage(vscode.env.language);
const lookup = (messages, key) => key.split(".").reduce((node, part) => (node == null ? undefined : node[part]), messages);
const fill = (text, vars = {}) => text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));

/** messages.<key>, in the display language, its {placeholders} filled from vars */
function msg(key, vars) {
    const text = lookup(LANGUAGES[language], `messages.${key}`) ?? lookup(LANGUAGES.en, `messages.${key}`) ?? key;
    return fill(text, vars);
}

/** messages.<key>.<plural form> for vars.count, in the display language (the form of English when the language lacks it) */
function plural(key, vars) {
    const form = new Intl.PluralRules(language).select(vars.count);
    const text = lookup(LANGUAGES[language], `messages.${key}.${form}`)
        ?? lookup(LANGUAGES.en, `messages.${key}.${new Intl.PluralRules("en").select(vars.count)}`) ?? key;
    return fill(text, vars);
}

module.exports = { msg, plural, resolveLanguage };
