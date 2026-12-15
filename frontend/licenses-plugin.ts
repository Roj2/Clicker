// Builds dist/licenses.json for the Open-source licenses page: the packages Vite actually bundled,
// plus the Android app's list that `npm run licenses` keeps in licenses/app.json.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

export interface Package { name: string; version: string; license: string; text: number | null }
export interface LicenseFile { texts: string[]; packages: Package[] }
export interface Licenses { texts: string[]; groups: { title: 'Web app' | 'Android app'; packages: Package[] }[] }
interface Entry { name: string; version: string; license: string; text: string | null }

const LICENSE_FILE = /^(licen[cs]e|copying|notice)/i

export function packageRoots(ids: string[]): string[] {
  const roots = new Set<string>()
  for (const id of ids) {
    if (id.startsWith('\0')) continue
    const path = id.split('?')[0].replaceAll('\\', '/')
    const at = path.lastIndexOf('/node_modules/')
    if (at === -1) continue
    const rest = path.slice(at + '/node_modules/'.length).split('/')
    const name = rest[0].startsWith('@') ? rest.slice(0, 2).join('/') : rest[0]
    roots.add(`${path.slice(0, at)}/node_modules/${name}`)
  }
  return [...roots]
}

function readEntry(root: string): Entry {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { name: string; version: string; license?: string }
  const files = readdirSync(root).filter((f) => LICENSE_FILE.test(f)).sort()
  const text = files.length ? files.map((f) => readFileSync(join(root, f), 'utf8')).join('\n\n') : null
  return { name: pkg.name, version: pkg.version, license: pkg.license ?? 'See text', text }
}

export function mergeLicenses(web: Entry[], app: LicenseFile): Licenses {
  const texts = [...app.texts]
  const packages = [...web]
    .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))
    .map(({ text, ...rest }) => {
      if (text === null) return { ...rest, text: null }
      const clean = text.replace(/\r\n?/g, '\n').trim()
      let index = texts.indexOf(clean)
      if (index === -1) index = texts.push(clean) - 1
      return { ...rest, text: index }
    })
  return { texts, groups: [{ title: 'Web app', packages }, { title: 'Android app', packages: app.packages }] }
}

export function licenses(): Plugin {
  return {
    name: 'clicker-licenses',
    apply: 'build',
    generateBundle() {
      const app = JSON.parse(readFileSync(new URL('./licenses/app.json', import.meta.url), 'utf8')) as LicenseFile
      // Tailwind's base styles ship in the CSS, which never shows up as a module.
      const tailwind = fileURLToPath(new URL('./node_modules/tailwindcss/package.json', import.meta.url))
      const web = packageRoots([...this.getModuleIds(), tailwind]).map(readEntry)
      this.emitFile({ type: 'asset', fileName: 'licenses.json', source: JSON.stringify(mergeLicenses(web, app)) })
    },
  }
}
