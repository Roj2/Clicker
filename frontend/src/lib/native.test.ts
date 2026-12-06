import { afterEach, describe, expect, it } from 'vitest'
import { fakeNative } from '../test/fakeNative'
import { callNative, isNative } from './native'

describe('native bridge', () => {
  afterEach(() => { delete window.clickerApp })

  it('is off in a normal browser', async () => {
    expect(isNative()).toBe(false)
    await expect(callNative('getToken')).rejects.toThrow()
  })

  it('matches each answer to its own call', async () => {
    const app = fakeNative()
    const first = callNative('getToken')
    const second = callNative('setTheme', 'dark')
    expect(app.sent.map(({ type, value }) => [type, value])).toEqual([['getToken', undefined], ['setTheme', 'dark']])
    app.answer(1, { ok: true, value: 'second' })
    app.answer(0, { ok: true, value: 'first' })
    expect(await first).toBe('first')
    expect(await second).toBe('second')
  })

  it('rejects when the app says no', async () => {
    const app = fakeNative()
    const call = callNative('getToken')
    app.answer(0, { ok: false })
    await expect(call).rejects.toThrow('getToken')
  })
})
