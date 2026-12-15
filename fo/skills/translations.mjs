// foss-office's own translation checks, run by the translations skill's check
// (.claude/skills/translations/scripts/translations.mjs, `npm run i18n:check`) after its common ones
// and its scans of the code (`usage` and `hardCoded` in skills/translations.json), as `checks` in
// skills/translations.json: the language files imported by the runtime, with known sections only,
// the manifest's strings, and the Vditor languages.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const RUNTIME = 'src/i18n/index.ts';
const SECTIONS = ['host', 'viewer', 'document', 'spreadsheet', 'markdown', 'pdf'];

/**
 * The checks, given the language files ({ en: {...} })
 * @param {{ root: string, config: { directory: string, base: string },
 *   languages: Record<string, Record<string, unknown>> }} context
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function check({ root, config, languages }) {
    const ROOT = root;
    const errors = [];
    const warnings = [];
    const dir = config.directory;

    // 1. every file imported by the runtime, with known sections only
    const runtime = readFileSync(join(ROOT, RUNTIME), 'utf8');
    const imported = [...runtime.matchAll(/from '\.\.\/\.\.\/i18n\/([\w-]+)\.json'/g)].map(m => m[1]);
    for (const [language, data] of Object.entries(languages)) {
        if (!imported.includes(language)) errors.push(`${dir}/${language}.json: not imported by ${RUNTIME}`);
        for (const section of Object.keys(data)) {
            if (!SECTIONS.includes(section)) errors.push(`${dir}/${language}.json: unknown section "${section}" (expected ${SECTIONS.join(', ')})`);
        }
    }
    for (const language of imported) {
        if (!existsSync(join(ROOT, dir, `${language}.json`))) errors.push(`${RUNTIME}: imports ${dir}/${language}.json, which does not exist`);
    }

    // 2. the manifest: VS Code only translates %key% values through package.nls.json
    const manifest = readFileSync(join(ROOT, 'package.json'), 'utf8');
    const manifestKeys = [...new Set([...manifest.matchAll(/"%([\w.-]+)%"/g)].map(m => m[1]))];
    if (manifestKeys.length) {
        const nls = existsSync(join(ROOT, 'package.nls.json')) ? JSON.parse(readFileSync(join(ROOT, 'package.nls.json'), 'utf8')) : {};
        for (const key of manifestKeys.filter(k => !(k in nls))) errors.push(`package.json: %${key}% is not defined in package.nls.json`);
    }

    // 3. the generated Vditor language scripts come from existing files
    const vditorConfig = readFileSync(join(ROOT, 'vditor/vite.config.ts'), 'utf8');
    const block = vditorConfig.match(/VDITOR_LANGUAGES[^{]*\{([^}]*)\}/);
    if (!block) errors.push('vditor/vite.config.ts: VDITOR_LANGUAGES not found');
    for (const match of block ? block[1].matchAll(/:\s*"([\w-]+)"/g) : []) {
        if (!languages[match[1]]) errors.push(`vditor/vite.config.ts: generates a Vditor script from i18n/${match[1]}.json, which does not exist`);
    }

    return { errors, warnings };
}
