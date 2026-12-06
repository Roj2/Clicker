import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const FILES = [
  'package.json',
  'package-lock.json',
  'backend/pyproject.toml',
  'mobile/src-tauri/Cargo.toml',
  'mobile/src-tauri/Cargo.lock',
  'CHANGELOG.md',
]

const isNewer = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number))
  return (x[0] - y[0] || x[1] - y[1] || x[2] - y[2]) > 0
}

export function bump(root, next, today) {
  if (!/^\d+\.\d+\.\d+$/.test(next ?? '')) throw new Error('usage: npm run bump <major.minor.patch>, for example npm run bump 0.2.0')
  const text = Object.fromEntries(FILES.map((file) => [file, readFileSync(join(root, file), 'utf8')]))
  const pkg = JSON.parse(text['package.json'])
  // Android refuses to install a lower version over a higher one.
  if (!isNewer(next, pkg.version)) throw new Error(`refusing ${pkg.version} -> ${next}: the new version must be higher`)

  const notes = text['CHANGELOG.md'].split('## [Unreleased]')[1]?.split(/\r?\n## /)[0].trim()
  if (!notes) throw new Error('write the changes under ## [Unreleased] in CHANGELOG.md first')

  const swap = (file, pattern) => {
    if (!pattern.test(text[file])) throw new Error(`could not find the version in ${file}`)
    return text[file].replace(pattern, `$1${next}$2`)
  }
  const lock = JSON.parse(text['package-lock.json'])
  lock.version = lock.packages[''].version = next

  // Worked out before anything is written, so a failure can't leave half the files changed.
  const edits = {
    'package.json': `${JSON.stringify({ ...pkg, version: next }, null, 2)}\n`,
    'package-lock.json': `${JSON.stringify(lock, null, 2)}\n`,
    'backend/pyproject.toml': swap('backend/pyproject.toml', /(\[project\][\s\S]*?\nversion = ")[^"]+(")/),
    'mobile/src-tauri/Cargo.toml': swap('mobile/src-tauri/Cargo.toml', /(\[package\][\s\S]*?\nversion = ")[^"]+(")/),
    'mobile/src-tauri/Cargo.lock': swap('mobile/src-tauri/Cargo.lock', /(name = "clicker"\r?\nversion = ")[^"]+(")/),
    'CHANGELOG.md': text['CHANGELOG.md'].replace('## [Unreleased]', `## [Unreleased]\n\n## [${next}] - ${today}`),
  }
  for (const [file, contents] of Object.entries(edits)) writeFileSync(join(root, file), contents)
  return pkg.version
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  try {
    // en-CA gives YYYY-MM-DD in local time; toISOString would be a day early here in the morning.
    const before = bump(root, process.argv[2], new Date().toLocaleDateString('en-CA'))
    console.log(`bumped ${before} -> ${process.argv[2]}. Next: npm run apk, then test it on the phone.`)
  } catch (e) {
    console.error(e.message)
    process.exit(1)
  }
}
