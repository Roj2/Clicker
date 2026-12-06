import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseAddress } from './address.js'

const origin = 'https://clicker.example.com'
for (const text of ['clicker.example.com', 'https://Clicker.Example.com/', '  clicker.example.com/activity ', 'HTTPS://clicker.example.com:443']) {
  test(`accepts ${JSON.stringify(text)}`, () => assert.deepEqual(parseAddress(text), { origin }))
}

test('keeps another port', () => assert.deepEqual(parseAddress('clicker.example.com:8443'), { origin: `${origin}:8443` }))

test('explains that http is not allowed', () =>
  assert.deepEqual(parseAddress('http://clicker.example.com'), { error: 'Use an https:// address.' }))

for (const text of ['', '   ', 'not an address', 'clicker', 'ftp://clicker.example.com', 'https://user:pw@clicker.example.com', 'javascript:alert(1)']) {
  test(`refuses ${JSON.stringify(text)}`, () => assert.deepEqual(parseAddress(text), { error: 'That doesn’t look like a web address.' }))
}
