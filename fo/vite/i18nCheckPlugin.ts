import type { Plugin } from 'vite'
import { fileURLToPath } from 'node:url'
import { checkI18n } from '../../.claude/skills/translations/scripts/translations.mjs'

// the extension's folder: the check reads its skills/translations.json
const ROOT = fileURLToPath(new URL('..', import.meta.url))

/** Checks i18n/<language>.json (the translations skill's check): errors fail a build, the dev server only reports them. */
export function i18nCheckPlugin(): Plugin {
  let isBuild = false
  const report = async () => {
    const result = await checkI18n({ root: ROOT })
    result.errors.forEach(error => console.error(`[i18n] ✖ ${error}`))
    if (result.warnings.length) {
      console.warn(`[i18n] ${result.warnings.length} warning(s)${result.missing && Object.keys(result.missing).length ? ` (missing translations in ${Object.keys(result.missing).join(', ')})` : ''}: npm run i18n:check lists the missing translations, -- --verbose the other warnings`)
    }
    return result
  }
  return {
    name: 'office-i18n-check',
    configResolved(config) {
      isBuild = config.command === 'build'
    },
    async buildStart() {
      const { errors } = await report()
      if (errors.length && isBuild) {
        this.error(`${errors.length} translation error(s), see above`)
      }
    },
    configureServer(server) {
      server.watcher.add('i18n/*.json')
      server.watcher.on('change', path => {
        if (/[\\/]i18n[\\/][\w-]+\.json$/.test(path)) void report()
      })
    },
  }
}
