import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const urls = (text) => [...text.matchAll(/https:\/\/[^"'\s]+/g)].map((m) => m[0]).sort()
const keys = (text) => [...new Set(text.match(/\b(author|source|license|issues)\b(?=["':\s])/g))].sort()

test('the app opens the same links the About screen shows', () => {
  const web = read('frontend/src/features/about/links.ts')
  const app = read('mobile/src-tauri/android/Bridge.kt')
  const appLinks = app.slice(app.indexOf('mapOf('), app.indexOf(')', app.indexOf('mapOf(')))
  assert.deepEqual(urls(appLinks), urls(web))
  assert.deepEqual(keys(appLinks), ['author', 'issues', 'license', 'source'])
  assert.deepEqual(keys(web), ['author', 'issues', 'license', 'source'])
})
