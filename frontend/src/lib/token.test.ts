import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fakeNative } from '../test/fakeNative'
import { clearToken, getToken, loadToken, setToken } from './token'

describe('device token', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => { delete window.clickerApp })

  it('lives in localStorage in a browser', async () => {
    setToken('a')
    expect(localStorage.getItem('clicker.token')).toBe('a')
    await loadToken()
    expect(getToken()).toBe('a')
    clearToken()
    expect(getToken()).toBeNull()
  })

  it('lives in the app, not in localStorage, on Android', async () => {
    const app = fakeNative(({ type }) => ({ ok: true, value: type === 'getToken' ? 'stored' : null }))
    await loadToken()
    expect(getToken()).toBe('stored')
    setToken('new')
    expect(getToken()).toBe('new')
    clearToken()
    expect(getToken()).toBeNull()
    expect(app.sent.map(({ type, value }) => [type, value])).toEqual([['getToken', undefined], ['setToken', 'new'], ['clearToken', undefined]])
    expect(localStorage.length).toBe(0)
  })

  it('starts unpaired when the app cannot read its storage', async () => {
    fakeNative(() => ({ ok: false }))
    await expect(loadToken()).resolves.toBeUndefined()
    expect(getToken()).toBeNull()
  })
})
