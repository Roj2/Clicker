import { describe, expect, it, vi } from 'vitest'
import { onBack } from './back'

describe('back gesture', () => {
  it('is not handled when nothing is open', () => expect(window.__clickerBack?.()).toBe(false))

  it('asks the newest handler first, then older ones', () => {
    const older = vi.fn(() => true)
    const newer = vi.fn(() => true)
    const offOlder = onBack(older)
    const offNewer = onBack(newer)
    expect(window.__clickerBack?.()).toBe(true)
    expect([newer.mock.calls.length, older.mock.calls.length]).toEqual([1, 0])
    offNewer()
    expect(window.__clickerBack?.()).toBe(true)
    expect(older).toHaveBeenCalledOnce()
    offOlder()
    expect(window.__clickerBack?.()).toBe(false)
  })

  it('moves on to the next handler when one declines', () => {
    const older = vi.fn(() => true)
    const offs = [onBack(older), onBack(() => false)]
    expect(window.__clickerBack?.()).toBe(true)
    expect(older).toHaveBeenCalledOnce()
    offs.forEach((off) => off())
  })
})
