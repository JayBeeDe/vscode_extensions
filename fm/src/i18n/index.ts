// The texts shown, for the extension host and its pages, in VS Code's display language.
// They live in i18n/<language>.json: English is complete, the other languages hold only what
// they translate, and a missing text shows English. The texts of package.json are in their
// `manifest` section, which the translations skill (`--nls`) turns into the package.nls files.
import en from '../../i18n/en.json';
import de from '../../i18n/de.json';
import es from '../../i18n/es.json';
import fr from '../../i18n/fr.json';
import ja from '../../i18n/ja.json';
import pt from '../../i18n/pt.json';
import ru from '../../i18n/ru.json';
import zh from '../../i18n/zh.json';

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

/** Every key of the English file, e.g. `host.export.done`. */
export type MessageKey = Leaves<typeof en>;

/** The keys of one section, without it: `SectionKey<'host'>` holds `export.done`. */
export type SectionKey<S extends string, K = MessageKey> = K extends `${S}.${infer R}` ? R : never;

export type MessageVars = Record<string, string | number>;

const LANGUAGES = { en, de, es, fr, ja, pt, ru, zh };
type Language = keyof typeof LANGUAGES;

let language: Language = 'en';

/** The language of a VS Code locale, without its region: `pt-br` gives `pt`, `zh-cn` gives `zh`. */
export function resolveLanguage(locale?: string): Language {
  const code = (locale || 'en').toLowerCase().split(/[-_]/)[0];
  return Object.hasOwn(LANGUAGES, code) ? code as Language : 'en';
}

export function setLanguage(locale?: string) {
  language = resolveLanguage(locale);
}

const lookup = (messages: any, key: string): string | undefined =>
  key.split('.').reduce((node, part) => (node == null ? undefined : node[part]), messages);

/** A text in the language set, its {placeholders} filled from `vars`. */
export function translate(key: MessageKey, vars: MessageVars = {}): string {
  const text = lookup(LANGUAGES[language], key) ?? lookup(en, key) ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}
