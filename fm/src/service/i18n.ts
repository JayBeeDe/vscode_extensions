import * as vscode from 'vscode';
import { MessageVars, SectionKey, setLanguage, translate } from '../i18n';

setLanguage(vscode.env.language);

/** A text of the extension host: the `host` section of i18n/<language>.json. */
export function i18n(key: SectionKey<'host'>, vars?: MessageVars): string {
  return translate(`host.${key}`, vars);
}
