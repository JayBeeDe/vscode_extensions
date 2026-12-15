#!/usr/bin/env node
// Checks an extension's translations, <extension>/<directory>/<language>.json, against the base
// language (English): files, keys, types, placeholders, copies of the English text, and the keys
// each language is missing, listed by language. Errors make the check fail; warnings are only
// reported. Configured by <extension>/skills/translations.json (see this skill's SKILL.md).
//
// Run from the extension's folder (its `i18n:check` script), or from anywhere with --root:
//
//   node <this script> [--root <folder>] [--verbose] [--summary <file>]
//   node <this script> [--root <folder>] --json
//   node <this script> [--root <folder>] --exclude <language>:<key>…
//   node <this script> [--root <folder>] --write <file.json>
//   node <this script> [--root <folder>] --nls
//
// --verbose lists every warning but the missing translations (always listed), --summary appends
// the result as Markdown to a file (CI passes $GITHUB_STEP_SUMMARY). --json prints the coverage,
// the missing keys and their prompt tree, for the skill. --exclude adds keys to the exclusions of
// skills/translations.json; --write adds translations, { "<language>": { "<key>": "<text>" } },
// each in the language's file at English's place (one identical to English is excluded instead).
// --nls writes the package.nls*.json files VS Code translates the manifest with, from the section
// of the language files named by `manifest` in skills/translations.json (run by the build).
import { existsSync, readdirSync, readFileSync, appendFileSync, writeFileSync, statSync, rmSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PLACEHOLDER = /\{(\w+)\}/g;
// PDF.js picks a plural form with a macro: find_match_count={[ plural(total) ]}
const MACRO = /\{\[\s*(\w+)\(\s*(\w+)\s*\)\s*\]\}/g;
// ICU plurals: {count, plural, one {# reply} other {# replies}}
const ICU = /\{(\w+),\s*(plural|select|selectordinal)\s*,/g;
// a plural form, named as a key (loading.mermaid.few) or as PDF.js does (find.match.count.[few])
const PLURAL_FORM = /\.\[?(zero|one|two|few|many|other)\]?$/;
const MISSING = ' is missing (English: ';
const PLURAL_ORDER = ['zero', 'one', 'two', 'few', 'many', 'other'];
// VS Code's display languages written with a region, by language: they get a copy of their
// language's package.nls file
const NLS_REGIONS = { pt: ['pt-br'], zh: ['zh-cn', 'zh-tw'] };
/** the %key% strings of the extension's package.json */
const manifestKeys = root => [...new Set([...readFileSync(join(root, 'package.json'), 'utf8').matchAll(/"%([\w.-]+)%"/g)].map(m => m[1]))];
/**
 * the base language's key a plural form stands for, when the base language has no such form but
 * pluralizes that key (Russian `ahead.few`, English having only `ahead.one` and `ahead.other`):
 * its `other` form (or the form itself, written as the base language writes them)
 */
const pluralReference = (english, key) => {
    const match = key.match(/^(.*)\.(\[?)(zero|one|two|few|many|other)(\]?)$/);
    if (!match) return undefined;
    const other = `${match[1]}.${match[2]}other${match[4]}`;
    return english.has(other) ? other : undefined;
};
// a string literal of two letters or more, `{literal}` in a hard-coded string pattern
const LITERAL = String.raw`(?<quote>['"\`])(?<text>(?:(?!\k<quote>).)*[A-Za-z]{2}(?:(?!\k<quote>).)*)\k<quote>`;

/** the files under paths (relative to root), but those under exclude, matching ext */
function listFiles(root, paths, exclude = [], ext = /\.(ts|tsx|js|mjs|html)$/) {
    const out = [];
    const skip = exclude.map(p => join(root, p));
    const walk = path => {
        if (skip.some(p => path === p || path.startsWith(p + '/')) || !existsSync(path)) return;
        if (statSync(path).isDirectory()) {
            for (const name of readdirSync(path)) if (name !== 'node_modules') walk(join(path, name));
        } else if (ext.test(path) && !path.endsWith('.d.ts')) {
            out.push(path);
        }
    };
    paths.forEach(p => walk(join(root, p)));
    return out;
}

/** Blanks out the block comments, keeping the line numbers. */
const withoutBlockComments = text => text.replace(/\/\*[\s\S]*?\*\//g, comment => comment.replace(/[^\n]/g, ' '));

/**
 * The keys the code uses (config.usage): each one must exist in the base language, and each key
 * of the base language must be used. By section: the files reading it, and how they name a key
 * (see SKILL.md, "The configuration file")
 */
export function checkUsage(root, config, english) {
    const errors = [];
    const warnings = [];
    const base = `${config.directory}/${config.base}.json`;
    for (const [section, usage] of Object.entries(config.usage ?? {})) {
        const calls = (usage.calls ?? []).map(p => new RegExp(p, 'g'));
        const prefixPatterns = (usage.prefixes ?? []).map(p => new RegExp(p, 'g'));
        // a key named by an id: its path without the section, joined with `separator`, without the parts matching `skip`
        const id = usage.id && (key => key.split('.').slice(1).filter(part => !new RegExp(usage.id.skip ?? '(?!)').test(part)).join(usage.id.separator ?? '.'));
        const used = new Set();
        const prefixes = new Set();
        let sources = '';
        for (const path of listFiles(root, usage.files ?? [], usage.exclude, usage.ext ? new RegExp(usage.ext) : undefined)) {
            const text = withoutBlockComments(readFileSync(path, 'utf8'));
            sources += text;
            for (const pattern of calls) {
                for (const match of text.matchAll(pattern)) {
                    const key = `${section}.${match[1]}`;
                    used.add(key);
                    if (!english.has(key) && usage.undefinedKeys !== false) {
                        const line = text.slice(0, match.index).split('\n').length;
                        errors.push(`${relative(root, path)}:${line}: ${key} does not exist in ${base}`);
                    }
                }
            }
            for (const pattern of prefixPatterns) {
                for (const match of text.matchAll(pattern)) prefixes.add(`${section}.${match[1]}`);
            }
        }
        for (const key of english.keys()) {
            if (!key.startsWith(`${section}.`) || used.has(key)) continue;
            // a key built at run time from a prefix (`l10n.get("document_properties_linearized_" + …)`)
            const full = id ? `${section}.${id(key)}` : key;
            if ([...prefixes].some(p => full.startsWith(p))) continue;
            // a key built at run time from its name (toolbar names, actions...): found by its last part, or its id
            const name = id ? id(key) : key.split('.').pop();
            if (usage.mentions && new RegExp(String.raw`['"\`.]${name.replace(/[-\\^$*+?.()|[\]{}]/g, '\\$&')}\b`).test(sources)) continue;
            warnings.push(`${base}: ${key} is not used`);
        }
    }
    return { errors, warnings };
}

/**
 * Hard-coded UI strings (config.hardCoded): a line of the files matching one of the patterns,
 * `{literal}` standing for a string literal. A line holding `i18n-ignore` is skipped, as comments
 */
export function checkHardCoded(root, config) {
    const warnings = [];
    const patterns = (config.hardCoded?.patterns ?? []).map(p => new RegExp(p.replaceAll('{literal}', LITERAL)));
    for (const scan of config.hardCoded?.files ?? []) {
        for (const path of listFiles(root, scan.files, scan.exclude, scan.ext ? new RegExp(scan.ext) : undefined)) {
            readFileSync(path, 'utf8').split('\n').forEach((line, index) => {
                if (line.includes('i18n-ignore') || /^\s*(\/\/|\*)/.test(line)) return;
                const match = patterns.map(pattern => line.match(pattern)).find(Boolean);
                if (match) warnings.push(`${relative(root, path)}:${index + 1}: hard-coded UI string "${match.groups?.text ?? match[0]}"`);
            });
        }
    }
    return { warnings };
}

/** the extension's skills/translations.json, with its defaults */
export function readConfig(root) {
    const file = join(root, 'skills', 'translations.json');
    if (!existsSync(file)) throw new Error(`no ${file}: the translations skill is not enabled for this extension`);
    const config = JSON.parse(readFileSync(file, 'utf8'));
    return { file, directory: 'i18n', base: 'en', exclude: {}, sameInEveryLanguage: [], ...config };
}

/** key → value, with lists (month names...) kept as values */
export function flatten(tree, prefix = '', out = new Map()) {
    for (const [key, value] of Object.entries(tree)) {
        if (value && typeof value === 'object' && !Array.isArray(value)) flatten(value, `${prefix}${key}.`, out);
        else out.set(`${prefix}${key}`, value);
    }
    return out;
}

const strings = value => (Array.isArray(value) ? value : [value]).filter(v => typeof v === 'string');
const placeholders = value => [...new Set(strings(value).flatMap(s => [
    ...[...s.matchAll(PLACEHOLDER)].map(m => m[1]),
    ...[...s.matchAll(MACRO)].map(m => `[ ${m[1]}(${m[2]}) ]`),
    ...[...s.matchAll(ICU)].map(m => `${m[1]}, ${m[2]}`),
]))].sort().join(', ');
const kind = value => (Array.isArray(value) ? `list of ${value.length}` : typeof value);
// A copy is only suspicious for real sentences: two words of three letters or more, once the
// placeholders and the parentheses (formats, shortcuts) are removed.
const isSentence = text => (text.replace(PLACEHOLDER, '').replace(/\([^)]*\)/g, '').match(/\p{L}{3,}/gu) ?? []).length >= 2;

/** a plural form the language does not have (German has no `few`): nothing to translate */
const unusedPluralForm = (language, key) => {
    const form = key.match(PLURAL_FORM)?.[1];
    if (!form) return false;
    try { return !new Intl.PluralRules(language).resolvedOptions().pluralCategories.includes(form); } catch { return false; }
};

/** the exclusions of a language: its own and those of every language ("*"); a key, or a section ending in ".*" */
const exclusionsOf = (config, language) => [...(config.exclude['*'] ?? []), ...(config.exclude[language] ?? [])];
const isExcluded = (patterns, key) => patterns.some(p => (p.endsWith('.*') ? key.startsWith(p.slice(0, -1)) : key === p));

export const languageName = language => {
    try { return `${new Intl.DisplayNames(['en'], { type: 'language' }).of(language)} (${language})`; } catch { return language; }
};

/**
 * @typedef {object} CoverageRow
 * @property {string} language
 * @property {Record<string, { done: number, total: number }>} sections the keys done and the keys in all, by section
 */

/**
 * Runs the checks. Returns the errors and warnings, the coverage of each language by section,
 * and the keys each language is missing (exclusions and unused plural forms left out).
 * @param {{ root?: string }} [options] root: the extension's folder (default: the current one)
 * @returns {Promise<{ errors: string[], warnings: string[], coverage: CoverageRow[],
 *   missing: Record<string, string[]>, present: Record<string, Set<string>>,
 *   english: Map<string, unknown>, config: object }>} missing: language → the keys it lacks that
 *   need a translation; present: language → the keys it holds; english: the base language's keys
 */
export async function checkI18n({ root = process.cwd() } = {}) {
    const config = readConfig(root);
    const dir = join(root, config.directory);
    const errors = [];
    const warnings = [];

    // 1. the files: valid JSON objects
    const languages = {};
    for (const file of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
        try {
            const data = JSON.parse(readFileSync(join(dir, file), 'utf8'));
            if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('not an object');
            languages[file.slice(0, -5)] = data;
        } catch (e) {
            errors.push(`${config.directory}/${file}: invalid JSON (${e.message})`);
        }
    }
    if (!languages[config.base]) {
        errors.push(`${config.directory}/${config.base}.json is missing: it is the reference and the fallback`);
        return { errors, warnings, coverage: [], missing: {}, present: {}, english: new Map(), config };
    }

    // 2. every language against the base: same keys, types and placeholders, the missing keys
    const english = flatten(languages[config.base]);
    const sections = [...new Set([...english.keys()].map(k => k.split('.')[0]))];
    const same = new Set(config.sameInEveryLanguage);
    for (const [key, value] of english) {
        if (strings(value).some(s => s === '')) errors.push(`${config.directory}/${config.base}.json: ${key} is empty`);
        for (const s of strings(value)) {
            if (/\{\}|\$\d/.test(s)) errors.push(`${config.directory}/${config.base}.json: ${key} uses a positional placeholder, name it: {count}`);
        }
    }
    for (const [language, patterns] of Object.entries(config.exclude)) {
        if (language !== '*' && !languages[language]) errors.push(`skills/translations.json: excludes keys for ${language}, which has no ${config.directory}/${language}.json`);
        for (const p of patterns) {
            const known = p.endsWith('.*') ? [...english.keys()].some(k => k.startsWith(p.slice(0, -1))) : english.has(p);
            if (!known) warnings.push(`skills/translations.json: excludes ${p}${language === '*' ? '' : ` for ${language}`}, which is not in ${config.base}.json: remove it`);
        }
    }
    const coverage = [];
    const missing = {};
    // the keys each language holds
    const present = {};
    const untranslated = {};
    for (const [language, data] of Object.entries(languages)) {
        if (language === config.base) continue;
        const file = `${config.directory}/${language}.json`;
        const translated = flatten(data);
        present[language] = new Set(translated.keys());
        for (const [key, value] of translated) {
            // a plural form the base language doesn't have, compared with its `other` form
            const referenceKey = english.has(key) ? key : pluralReference(english, key);
            if (!referenceKey) {
                errors.push(`${file}: ${key} does not exist in ${config.base}.json`);
                continue;
            }
            const reference = english.get(referenceKey);
            if (kind(value) !== kind(reference)) {
                errors.push(`${file}: ${key} is a ${kind(value)}, ${config.base}.json has a ${kind(reference)}`);
                continue;
            }
            if (strings(value).some(s => s === '')) errors.push(`${file}: ${key} is empty: remove it to fall back to ${config.base}.json`);
            if (placeholders(value) !== placeholders(reference)) {
                errors.push(`${file}: ${key} has the placeholders {${placeholders(value)}}, ${config.base}.json has {${placeholders(reference)}}`);
            }
            if (JSON.stringify(value) === JSON.stringify(reference) && strings(value).some(isSentence) && !strings(value).every(s => same.has(s))) {
                (untranslated[language] ??= []).push(key);
            }
        }
        // the keys it lacks: those excluded, or plural forms it doesn't have, need nothing
        const patterns = exclusionsOf(config, language);
        const skipped = new Set();
        for (const key of english.keys()) {
            if (translated.has(key)) continue;
            if (isExcluded(patterns, key) || unusedPluralForm(language, key)) skipped.add(key);
            else (missing[language] ??= []).push(key);
        }
        const row = { language, sections: {} };
        for (const section of sections) {
            const keys = [...english.keys()].filter(k => k.startsWith(`${section}.`));
            const done = keys.filter(k => (translated.has(k) && !untranslated[language]?.includes(k)) || skipped.has(k)).length;
            row.sections[section] = { done, total: keys.length };
        }
        coverage.push(row);
    }
    for (const [language, keys] of Object.entries(missing)) {
        warnings.push(...keys.map(key => `${config.directory}/${language}.json: ${key}${MISSING}${JSON.stringify(english.get(key))})`));
    }
    for (const [language, keys] of Object.entries(untranslated)) {
        warnings.push(...keys.map(key => `${config.directory}/${language}.json: ${key} is a copy of the English text: translate it or remove it`));
    }

    // 3. the keys the code uses, and hard-coded strings, as configured
    const usage = checkUsage(root, config, english);
    errors.push(...usage.errors);
    warnings.push(...usage.warnings);
    warnings.push(...checkHardCoded(root, config).warnings);

    // 4. the manifest: its %key% strings and the section of the language files they come from
    const keys = manifestKeys(root);
    if (config.manifest) {
        const section = `${config.manifest}.`;
        const texts = [...english.keys()].filter(k => k.startsWith(section));
        for (const key of keys.filter(k => !english.has(`${section}${k}`))) errors.push(`package.json: %${key}% has no text in ${config.manifest} of ${config.directory}/${config.base}.json`);
        for (const key of texts.filter(k => !keys.includes(k.slice(section.length)))) warnings.push(`${config.directory}/${config.base}.json: ${key} is not used`);
    } else if (keys.length) {
        errors.push(`package.json: uses %${keys[0]}%${keys.length > 1 ? ` and ${keys.length - 1} other key(s)` : ''}, but skills/translations.json names no manifest section to translate them from`);
    }

    // 5. the extension's own checks, if any
    if (config.checks) {
        const module = await import(pathToFileURL(join(root, config.checks)).href);
        const own = await module.check({ root, config, languages, english, flatten });
        errors.push(...(own.errors ?? []));
        warnings.push(...(own.warnings ?? []));
    }
    return { errors, warnings, coverage, missing, present, english, config };
}

/**
 * The coverage of each language by section, as a Markdown table
 * @param {CoverageRow[]} coverage
 * @returns {string}
 */
export function coverageTable(coverage) {
    if (!coverage.length) return '';
    const sections = Object.keys(coverage[0].sections);
    const percent = ({ done, total }) => (total ? `${Math.floor((done / total) * 100)}%` : '-');
    const lines = [
        `| Language | ${sections.join(' | ')} | Total |`,
        `| --- | ${sections.map(() => '---:').join(' | ')} | ---: |`,
    ];
    for (const { language, sections: counts } of coverage) {
        const all = Object.values(counts).reduce((sum, s) => ({ done: sum.done + s.done, total: sum.total + s.total }), { done: 0, total: 0 });
        lines.push(`| ${language} | ${sections.map(s => percent(counts[s])).join(' | ')} | ${percent(all)} |`);
    }
    return lines.join('\n');
}

/**
 * The missing keys, by language, with their English text: lines of text, or of Markdown
 * @param {Record<string, string[]>} missing
 * @param {Map<string, unknown>} english
 * @param {boolean} [markdown]
 * @returns {string[]}
 */
export function missingList(missing, english, markdown = false) {
    const lines = [];
    for (const [language, keys] of Object.entries(missing)) {
        lines.push(markdown ? `- **${language}** (${keys.length})` : `${language} (${keys.length}):`);
        for (const key of keys) {
            const text = JSON.stringify(english.get(key));
            lines.push(markdown ? `  - \`${key}\`: ${text}` : `  ${key}: ${text}`);
        }
    }
    return lines;
}

/**
 * The prompts of the skill, as a tree: for each language, one node per top-level section holding
 * missing keys, each node going down while a single subsection holds all its missing keys. A
 * node's children (its details) are its missing keys directly under it, as one group, then each
 * subsection holding missing keys; a group of one key is that key, and a node holding keys only
 * has them as children. A section is `complete` when the language holds none of its keys.
 */
export function promptTree(missing, english, present = {}) {
    const nodes = [];
    for (const [language, keys] of Object.entries(missing)) {
        const name = languageName(language);
        const under = (path, list) => list.filter(k => k.startsWith(`${path}.`));
        const keyNode = (key, id) => ({ id, language, kind: 'key', path: key, keys: [key], title: `${key} is missing for ${name}` });
        const groupNode = (list, id, path) => (list.length === 1 ? keyNode(list[0], id) : {
            id, language, kind: 'keys', path, keys: list,
            title: `${list.length === 2 ? `${list[0]} and ${list[1]}` : `${list.length} keys of ${path}`} are missing for ${name}`,
            children: list.map((key, i) => keyNode(key, `${id}.${i + 1}`)),
        });
        const sectionNode = (path, id) => {
            const lacking = under(path, keys);
            if (lacking.length === 1) return keyNode(lacking[0], id);
            const depth = path.split('.').length;
            const leaves = lacking.filter(k => k.split('.').length === depth + 1);
            const subsections = [...new Set(lacking.filter(k => k.split('.').length > depth + 1).map(k => k.split('.').slice(0, depth + 1).join('.')))];
            // a single subsection holding them all: that one
            if (!leaves.length && subsections.length === 1) return sectionNode(subsections[0], id);
            // the whole section missing: the language holds none of its keys
            const whole = !under(path, [...english.keys()]).some(k => present[language]?.has(k));
            const node = {
                id, language, kind: 'section', path, keys: lacking, complete: whole,
                title: whole ? `${path} section is missing for ${name} (${lacking.length} keys)` : `${path} section is partially missing for ${name} (${lacking.length} keys)`,
            };
            if (!subsections.length) {
                // keys only: one prompt each
                node.children = leaves.map((key, i) => keyNode(key, `${id}.${i + 1}`));
                return node;
            }
            // its own keys as one prompt (a key alone: that key), then each subsection
            const children = leaves.length ? [groupNode(leaves, `${id}.1`, path)] : [];
            subsections.forEach(sub => children.push(sectionNode(sub, `${id}.${children.length + 1}`)));
            node.children = children;
            return node;
        };
        for (const section of [...new Set(keys.map(k => k.split('.')[0]))]) nodes.push(sectionNode(section, `${nodes.length + 1}`));
    }
    return nodes;
}

/** keys added to the exclusions of skills/translations.json, in the base language's order */
export function addExclusions(root, entries) {
    const config = readConfig(root);
    const raw = JSON.parse(readFileSync(config.file, 'utf8'));
    const english = [...flatten(JSON.parse(readFileSync(join(root, config.directory, `${config.base}.json`), 'utf8'))).keys()];
    raw.exclude ??= {};
    for (const entry of entries) {
        const at = entry.indexOf(':');
        if (at < 1) throw new Error(`--exclude takes <language>:<key>, not ${entry}`);
        const [language, key] = [entry.slice(0, at), entry.slice(at + 1)];
        if (!english.includes(key)) throw new Error(`${key} is not in ${config.base}.json`);
        const list = new Set(raw.exclude[language] ?? []);
        list.add(key);
        raw.exclude[language] = [...list].sort((a, b) => english.indexOf(a) - english.indexOf(b));
    }
    raw.exclude = Object.fromEntries(Object.entries(raw.exclude).sort(([a], [b]) => (a === '*' ? -1 : b === '*' ? 1 : a.localeCompare(b))));
    writeFileSync(config.file, `${JSON.stringify(raw, null, 4)}\n`);
}

/**
 * translations added to the languages' files, each key inserted after the nearest key before it
 * in the base language that the file holds (its section created the same way when missing): the
 * rest of the file, its order included, stays as it is. A translation identical to the base
 * language is not written: the key is excluded for that language instead (the fallback already
 * shows that text). Returns the keys written and excluded, by language.
 */
export function writeTranslations(root, translations) {
    const config = readConfig(root);
    const dir = join(root, config.directory);
    const base = JSON.parse(readFileSync(join(dir, `${config.base}.json`), 'utf8'));
    const english = flatten(base);
    /** name: value inserted in target, after the nearest of its previous siblings in reference that target holds */
    const insert = (target, reference, name, value) => {
        if (name in target) return { ...target, [name]: value };
        // a plural form the base language doesn't have: placed in the plural order
        const bare = n => n.replace(/^\[|\]$/g, '');
        const order = name in reference ? Object.keys(reference)
            : [...new Set([...Object.keys(reference), ...Object.keys(target), name])].filter(n => PLURAL_ORDER.includes(bare(n))).sort((a, b) => PLURAL_ORDER.indexOf(bare(a)) - PLURAL_ORDER.indexOf(bare(b)));
        let after = null;
        for (let i = order.indexOf(name) - 1; i >= 0 && after === null; i--) if (order[i] in target) after = order[i];
        const entries = Object.entries(target);
        entries.splice(after === null ? 0 : entries.findIndex(([k]) => k === after) + 1, 0, [name, value]);
        return Object.fromEntries(entries);
    };
    const put = (target, reference, [name, ...rest], value) => {
        if (!rest.length) return insert(target, reference, name, value);
        const updated = put(target[name] ?? {}, reference[name], rest, value);
        return name in target ? { ...target, [name]: updated } : insert(target, reference, name, updated);
    };
    const result = { written: {}, excluded: {} };
    const exclusions = [];
    for (const [language, all] of Object.entries(translations)) {
        const file = join(dir, `${language}.json`);
        if (!existsSync(file)) throw new Error(`no ${config.directory}/${language}.json`);
        for (const key of Object.keys(all)) if (!english.has(key) && !pluralReference(english, key)) throw new Error(`${key} is not in ${config.base}.json`);
        // the same text as the base language: excluded, not written
        const added = {};
        for (const [key, value] of Object.entries(all)) {
            if (english.has(key) && JSON.stringify(value) === JSON.stringify(english.get(key))) {
                exclusions.push(`${language}:${key}`);
                (result.excluded[language] ??= []).push(key);
            } else {
                added[key] = value;
                (result.written[language] ??= []).push(key);
            }
        }
        if (!Object.keys(added).length) continue;
        const text = readFileSync(file, 'utf8');
        const indent = text.match(/\n([ \t]+)"/)?.[1] ?? '  ';
        let data = JSON.parse(text);
        // in the base language's order, so that a key finds the ones added before it
        // the base language's order; the plural forms it doesn't have after them, in the plural order
        const extra = Object.keys(added).filter(k => !english.has(k)).sort((a, b) => PLURAL_ORDER.indexOf(a.split('.').pop().replace(/[[\]]/g, '')) - PLURAL_ORDER.indexOf(b.split('.').pop().replace(/[[\]]/g, '')));
        for (const key of [...[...english.keys()].filter(k => k in added), ...extra]) data = put(data, base, key.split('.'), added[key]);
        writeFileSync(file, `${JSON.stringify(data, null, indent)}\n`);
    }
    if (exclusions.length) addExclusions(root, exclusions);
    return result;
}

/**
 * The package.nls.json files of the manifest, from the `manifest` section of the language files:
 * package.nls.json from the base language, package.nls.<language>.json from each other one, with
 * what it translates (VS Code falls back to the base language), copied for the regions VS Code
 * names it with (pt-br). The earlier ones are removed first, those of a removed language included.
 * Fails when a %key% of package.json has no text in the base language.
 */
export function writeNls(root) {
    const config = readConfig(root);
    if (!config.manifest) throw new Error('skills/translations.json names no manifest section');
    const dir = join(root, config.directory);
    const section = data => flatten(data[config.manifest] ?? {});
    const base = section(JSON.parse(readFileSync(join(dir, `${config.base}.json`), 'utf8')));
    const lacking = manifestKeys(root).filter(k => !base.has(k));
    if (lacking.length) throw new Error(`package.json uses keys without a text in ${config.manifest} of ${config.directory}/${config.base}.json: ${lacking.join(', ')}`);
    for (const file of readdirSync(root).filter(f => /^package\.nls(\.[\w-]+)?\.json$/.test(f))) rmSync(join(root, file));
    const written = [];
    for (const file of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
        const language = file.slice(0, -5);
        const strings = Object.fromEntries(section(JSON.parse(readFileSync(join(dir, file), 'utf8'))));
        for (const name of language === config.base ? [''] : [language, ...(NLS_REGIONS[language] ?? [])]) {
            const out = name ? `package.nls.${name}.json` : 'package.nls.json';
            writeFileSync(join(root, out), `${JSON.stringify(strings, null, 2)}\n`);
            written.push(out);
        }
    }
    return written;
}

function summarize(warnings) {
    const counts = {};
    for (const warning of warnings) {
        const type = warning.includes(MISSING) ? 'missing translations' : warning.includes('copy of the English') ? 'untranslated copies'
            : warning.includes('is not used') ? 'unused keys' : warning.includes('hard-coded') ? 'hard-coded strings' : 'other warnings';
        counts[type] = (counts[type] ?? 0) + 1;
    }
    return Object.entries(counts).map(([type, count]) => `${count} ${type}`).join(', ');
}

/** the command line (no top-level await: Vite loads this file, through its config, as CommonJS) */
async function main() {
    const argv = process.argv.slice(2);
    const option = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
    const root = resolve(option('--root') ?? process.cwd());
    try {
        if (argv.includes('--exclude')) {
            addExclusions(root, argv.slice(argv.indexOf('--exclude') + 1).filter(a => !a.startsWith('--')));
            process.exit(0);
        }
        if (argv.includes('--nls')) {
            console.log(`written ${writeNls(root).join(', ')}`);
            process.exit(0);
        }
        if (option('--write')) {
            const { written, excluded } = writeTranslations(root, JSON.parse(readFileSync(resolve(option('--write')), 'utf8')));
            for (const [language, keys] of Object.entries(written)) console.log(`${language}: written ${keys.join(', ')}`);
            for (const [language, keys] of Object.entries(excluded)) console.log(`${language}: same as ${readConfig(root).base}, excluded instead ${keys.join(', ')}`);
            process.exit(0);
        }
    } catch (e) {
        console.error(`✖ ${e.message}`);
        process.exit(1);
    }
    const { errors, warnings, coverage, missing, present, english } = await checkI18n({ root });
    if (argv.includes('--json')) {
        const texts = Object.fromEntries([...new Set(Object.values(missing).flat())].map(k => [k, english.get(k)]));
        console.log(JSON.stringify({ errors, coverage, missing, texts, prompts: promptTree(missing, english, present) }, null, 2));
        process.exit(errors.length ? 1 : 0);
    }
    const isMissing = w => w.includes(MISSING);
    const others = warnings.filter(w => !isMissing(w));
    errors.forEach(e => console.error(`✖ ${e}`));
    if (argv.includes('--verbose')) others.forEach(w => console.warn(`⚠ ${w}`));
    if (Object.keys(missing).length) console.log(`\nMissing translations (English shown):\n${missingList(missing, english).join('\n')}`);
    console.log(`\n${coverageTable(coverage)}\n`);
    console.log(`${errors.length} error(s), ${warnings.length} warning(s)${warnings.length ? ` (${summarize(warnings)}${others.length && !argv.includes('--verbose') ? ', --verbose lists the others' : ''})` : ''}`);
    const summary = option('--summary');
    if (summary) {
        const report = [
            '## Translations', '', coverageTable(coverage), '',
            `${errors.length} error(s), ${warnings.length} warning(s)${warnings.length ? ` (${summarize(warnings)})` : ''}`,
            ...(errors.length ? ['', '### Errors', '', ...errors.map(e => `- ${e}`)] : []),
            ...(Object.keys(missing).length ? ['', '### Missing translations', '', ...missingList(missing, english, true)] : []),
            ...(others.length ? ['', '<details><summary>Warnings</summary>', '', ...others.map(w => `- ${w}`), '', '</details>'] : []),
            '',
        ];
        appendFileSync(summary, report.join('\n'));
    }
    process.exitCode = errors.length ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
