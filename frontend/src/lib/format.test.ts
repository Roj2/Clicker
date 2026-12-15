import { afterEach, describe, expect, it } from 'vitest'
import { setHourCycle } from './clock'
import { browserName, countryName, formatSince, formatTime } from './format'

afterEach(() => localStorage.clear())

const now = new Date(2026, 11, 6, 15, 0)

describe('formatSince', () => {
  it('today shows the time', () => expect(formatSince(new Date(2026, 11, 6, 9, 12).toISOString(), now)).toBe('since 9:12 AM'))
  it('yesterday says so', () => expect(formatSince(new Date(2026, 11, 5, 23, 40).toISOString(), now)).toBe('since yesterday 11:40 PM'))
  it('older shows the date', () => expect(formatSince(new Date(2026, 11, 1, 8, 0).toISOString(), now)).toBe('since Dec 1'))
  it('null is empty', () => expect(formatSince(null, now)).toBe(''))
})

describe('formatTime', () => {
  it.each([
    [7, 5, '7:05 AM'], [0, 5, '12:05 AM'], [12, 0, '12:00 PM'], [23, 59, '11:59 PM'],
  ])('12-hour by default: %i:%i → %s', (h, m, text) => expect(formatTime(new Date(2026, 11, 6, h, m).toISOString())).toBe(text))

  it('24-hour when chosen, and back', () => {
    const at = new Date(2026, 11, 6, 7, 5).toISOString()
    setHourCycle(24)
    expect(formatTime(at)).toBe('07:05')
    setHourCycle(12)
    expect(formatTime(at)).toBe('7:05 AM')
    expect(localStorage.getItem('clicker.clock')).toBeNull()
  })
})

describe('countryName', () => {
  it('spells out a country code', () => expect(countryName('PH')).toBe('Philippines'))
  it('keeps codes that are not countries', () => expect(countryName('T1')).toBe('T1'))
})

describe('browserName', () => {
  it.each([
    ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', 'Chrome on Android'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0', 'Edge on Windows'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', 'Safari on iPhone'],
    ['curl/8.14.1', 'curl/8.14.1'],
  ])('%s', (userAgent, name) => expect(browserName(userAgent)).toBe(name))
})
