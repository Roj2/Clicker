import { describe, expect, it } from 'vitest'
import { BusyError, isNewer, readCheck } from './release'

describe('isNewer', () => {
  it.each([
    ['0.2.5', '0.2.4', true],
    ['v0.3.0', '0.2.9', true],
    ['1.0.0', '0.9.9', true],
    ['0.2.10', '0.2.9', true],
    ['0.2.4', '0.2.4', false],
    ['v0.2.4', '0.2.4', false],
    ['0.2.3', '0.2.4', false],
  ])('%s over %s is %s', (candidate, current, newer) => {
    expect(isNewer(candidate, current)).toBe(newer)
  })
})

describe('readCheck', () => {
  it('offers a newer release that has its APK', () => {
    expect(readCheck('{"current":"0.2.4","latest":"v0.2.5","apk":true}')).toEqual({ current: '0.2.4', available: '0.2.5' })
  })

  it('offers nothing while the release still has no APK', () => {
    expect(readCheck('{"current":"0.2.4","latest":"v0.2.5","apk":false}')).toEqual({ current: '0.2.4', available: null })
  })

  it('offers nothing when the app is up to date', () => {
    expect(readCheck('{"current":"0.2.5","latest":"v0.2.5","apk":true}')).toEqual({ current: '0.2.5', available: null })
  })

  it('refuses a tag that is not a plain version', () => {
    expect(readCheck('{"current":"0.2.4","latest":"v0.2.5-beta","apk":true}')).toEqual({ current: '0.2.4', available: null })
  })

  it('turns a failed lookup into an error', () => {
    expect(() => readCheck('{"current":"0.2.4","error":"offline"}')).toThrow()
    expect(() => readCheck(null)).toThrow()
  })
  it('reports when GitHub is busy and until when', () => {
    const error = (() => {
      try {
        readCheck('{"current":"0.2.6","error":"busy","retryAt":1797529982}')
      } catch (e) {
        return e
      }
    })()
    expect(error).toBeInstanceOf(BusyError)
    expect((error as BusyError).retryAt).toBe(1797529982_000)
  })
})
