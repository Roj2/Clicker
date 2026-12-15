// Lists the third-party code inside the Android app for its Open-source licenses page.
// Writes frontend/licenses/app.json; run `npm run licenses` after changing the app's Rust crates.
// With --check it only compares, so CI fails when the committed file is out of date.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'frontend/licenses/app.json')
export const LICENSE_FILE = /^(licen[cs]e|copying|notice)/i

export function pickCrates(metadata) {
  const nodes = new Map(metadata.resolve.nodes.map((n) => [n.id, n]))
  const macros = new Set(metadata.packages.filter((p) => p.targets?.some((t) => t.kind.includes('proc-macro'))).map((p) => p.id))
  const seen = new Set()
  const walk = (id) => {
    for (const d of nodes.get(id)?.deps ?? []) {
      // Build scripts, tests and macros run on the build machine; their code never reaches the app.
      if (seen.has(d.pkg) || macros.has(d.pkg) || !d.dep_kinds.some((k) => k.kind === null)) continue
      seen.add(d.pkg)
      walk(d.pkg)
    }
  }
  walk(metadata.resolve.root)
  return metadata.packages
    .filter((p) => seen.has(p.id))
    .map((p) => ({ name: p.name, version: p.version, license: p.license ?? 'See text', dir: dirname(p.manifest_path) }))
}

export function readLicenseText(dir) {
  const files = readdirSync(dir).filter((f) => LICENSE_FILE.test(f)).sort()
  return files.length ? files.map((f) => readFileSync(join(dir, f), 'utf8')).join('\n\n') : null
}

// Dual-licensed crates let the user pick either license, so the Apache text is a valid notice.
export function fallbackText(license, apache) {
  return /\bApache-2\.0\b/.test(license) ? apache : null
}

export function buildFile(entries) {
  const texts = []
  const packages = [...entries]
    .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))
    .map(({ name, version, license, text }) => {
      if (text === null) return { name, version, license, text: null }
      const clean = text.replace(/\r\n?/g, '\n').trim()
      let index = texts.indexOf(clean)
      if (index === -1) index = texts.push(clean) - 1
      return { name, version, license, text: index }
    })
  return { texts, packages }
}

function main() {
  const metadata = JSON.parse(execFileSync('cargo', [
    'metadata', '--format-version', '1', '--locked', '--filter-platform', 'aarch64-linux-android',
    '--manifest-path', join(ROOT, 'mobile/src-tauri/Cargo.toml'),
  ], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }))
  const apache = readFileSync(join(ROOT, 'scripts/licenses/Apache-2.0.txt'), 'utf8')
  const crates = pickCrates(metadata).map(({ dir, ...c }) => ({ ...c, text: readLicenseText(dir) ?? fallbackText(c.license, apache) }))
  const android = JSON.parse(readFileSync(join(ROOT, 'scripts/licenses/android.json'), 'utf8'))
    .map((p) => ({ ...p, text: apache }))
  const json = `${JSON.stringify(buildFile([...crates, ...android]), null, 2)}\n`
  if (process.argv.includes('--check')) {
    let current = ''
    try { current = readFileSync(OUT, 'utf8') } catch { /* missing counts as out of date */ }
    if (current !== json) {
      console.error('frontend/licenses/app.json is out of date: run npm run licenses')
      process.exit(1)
    }
    return
  }
  writeFileSync(OUT, json)
  console.log(`Wrote ${crates.length + android.length} packages to frontend/licenses/app.json`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
