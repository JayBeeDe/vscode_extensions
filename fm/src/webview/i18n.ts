import { MessageVars, SectionKey, setLanguage, translate } from '../i18n';

/** A key of the `page` section of i18n/<language>.json. */
export type PageKey = SectionKey<'page'>;

// The language of the page is written by provider/webviewPage.ts, with the texts of its HTML.
setLanguage(document.documentElement.lang);

export function $t(key: PageKey, vars?: MessageVars): string {
  return translate(`page.${key}`, vars);
}
