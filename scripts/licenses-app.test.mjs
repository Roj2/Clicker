import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildFile, fallbackText, pickCrates } from './licenses-app.mjs'

const pkg = (name, license = 'MIT') => ({
  id: `${name}-id`, name, version: '1.0.0', license, manifest_path: `/reg/${name}/Cargo.toml`,
  targets: [{ kind: [name.endsWith('_derive') ? 'proc-macro' : 'lib'] }],
})
const dep = (name, kind = null) => ({ pkg: `${name}-id`, dep_kinds: [{ kind, target: null }] })

const metadata = {
  packages: ['clicker', 'tauri', 'serde', 'serde_derive', 'syn', 'tauri-build', 'cc', 'mockito'].map((n) => pkg(n)),
  resolve: {
    root: 'clicker-id',
    nodes: [
      { id: 'clicker-id', deps: [dep('tauri'), dep('tauri-build', 'build'), dep('mockito', 'dev')] },
      { id: 'tauri-id', deps: [dep('serde'), dep('cc', 'build')] },
      { id: 'serde-id', deps: [dep('serde_derive')] },
      { id: 'serde_derive-id', deps: [dep('syn')] },
      { id: 'syn-id', deps: [] },
      { id: 'tauri-build-id', deps: [dep('serde')] },
      { id: 'cc-id', deps: [] },
      { id: 'mockito-id', deps: [] },
    ],
  },
}

test('keeps only crates compiled into the app: normal dependencies, not build scripts, tests or macros', () => {
  assert.deepEqual(pickCrates(metadata).map((c) => c.name).sort(), ['serde', 'tauri'])
  assert.equal(pickCrates(metadata).find((c) => c.name === 'tauri').dir.replaceAll('\\', '/'), '/reg/tauri')
})

test('stores each license text once, with the same line endings everywhere', () => {
  const file = buildFile([
    { name: 'b', version: '2.0.0', license: 'MIT', text: 'MIT text\r\nline two\r\n' },
    { name: 'a', version: '1.0.0', license: 'MIT', text: 'MIT text\nline two' },
    { name: 'c', version: '1.0.0', license: 'Unknown', text: null },
  ])
  assert.deepEqual(file.texts, ['MIT text\nline two'])
  assert.deepEqual(file.packages, [
    { name: 'a', version: '1.0.0', license: 'MIT', text: 0 },
    { name: 'b', version: '2.0.0', license: 'MIT', text: 0 },
    { name: 'c', version: '1.0.0', license: 'Unknown', text: null },
  ])
})

test('a crate without a license file gets the Apache text when its license allows it', () => {
  assert.equal(fallbackText('MIT OR Apache-2.0', 'APACHE'), 'APACHE')
  assert.equal(fallbackText('Apache-2.0/MIT', 'APACHE'), 'APACHE')
  assert.equal(fallbackText('BSD-3-Clause', 'APACHE'), null)
})
