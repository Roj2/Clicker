import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { bump, FILES } from './bump.mjs'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
const current = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')).version
const [major, minor] = current.split('.').map(Number)
const next = `${major}.${minor + 1}.0`
let root

const read = (file) => readFileSync(join(root, file), 'utf8')
const snapshot = () => FILES.map(read)

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'clicker-bump-'))
  for (const file of FILES) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    cpSync(join(repo, file), join(root, file))
  }
  writeFileSync(join(root, 'CHANGELOG.md'), '# Changelog\n\n## [Unreleased]\n\n### Added\n\n- Something new.\n')
})
afterEach(() => rmSync(root, { recursive: true }))

test('puts the new version everywhere and dates the changelog section', () => {
  bump(root, next, '2026-12-07')
  assert.equal(JSON.parse(read('package.json')).version, next)
  const lock = JSON.parse(read('package-lock.json'))
  assert.deepEqual([lock.version, lock.packages[''].version], [next, next])
  assert.match(read('backend/pyproject.toml'), new RegExp(`^version = "${next}"$`, 'm'))
  assert.match(read('mobile/src-tauri/Cargo.toml'), new RegExp(`^version = "${next}"$`, 'm'))
  assert.match(read('mobile/src-tauri/Cargo.lock'), new RegExp(`name = "clicker"\\r?\\nversion = "${next}"`))
  assert.match(read('CHANGELOG.md'), new RegExp(`## \\[Unreleased\\]\\n\\n## \\[${next}\\] - 2026-12-07\\n\\n### Added`))
})

test('leaves the versions of dependencies alone', () => {
  const before = read('mobile/src-tauri/Cargo.lock')
  bump(root, next, '2026-12-07')
  const changed = read('mobile/src-tauri/Cargo.lock').split('\n').filter((line, i) => line !== before.split('\n')[i])
  assert.equal(changed.length, 1)
})

for (const [why, version] of [['the same version', current], ['a lower version', '0.0.0'], ['two numbers', '1.2'], ['nothing', undefined]]) {
  test(`refuses ${why} and changes no file`, () => {
    const before = snapshot()
    assert.throws(() => bump(root, version, '2026-12-07'))
    assert.deepEqual(snapshot(), before)
  })
}

test('refuses when there is nothing under Unreleased, and changes no file', () => {
  for (const text of ['# Changelog\n', '# Changelog\n\n## [Unreleased]\n\n## [0.0.1] - 2026-01-01\n\n- Old.\n']) {
    writeFileSync(join(root, 'CHANGELOG.md'), text)
    const before = snapshot()
    assert.throws(() => bump(root, next, '2026-12-07'), /Unreleased/)
    assert.deepEqual(snapshot(), before)
  }
})
