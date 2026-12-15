import { describe, expect, it } from 'vitest'
import type { AuditEntry } from '../../lib/api'
import { entryDetails, formatEntry, groupByDay } from './formatEntry'

const base: AuditEntry = {
  id: 1, at: new Date(2026, 11, 6, 14, 2).toISOString(), deviceId: 'd', deviceName: 'Pixel 8', action: 'power_press',
  result: 'ok', ip: '112.198.1.2', country: 'PH', userAgent: null, detail: null,
}
const e = (over: Partial<AuditEntry>) => ({ ...base, ...over })

describe('formatEntry', () => {
  it.each([
    ['power_press', 'Power on'],
    ['power_hold', 'Force off'],
    ['pin_failed', 'Wrong PIN'],
    ['pin_locked', 'PIN locked'],
    ['pair', 'Device paired'],
    ['pair_failed', 'Pairing failed'],
    ['device_revoked', 'Device removed'],
    ['pin_changed', 'PIN changed'],
    ['access_rejected', 'Blocked request'],
    ['service_started', 'Clicker started'],
    ['pc_on', 'PC turned on'],
    ['pc_off', 'PC turned off'],
    ['something_new', 'something_new'],
  ])('%s → %s', (action, title) => {
    expect(formatEntry(e({ action })).title).toBe(title)
  })

  it('the PC turning off after a press is a plain entry from the Pi', () => {
    const f = formatEntry(e({ action: 'pc_off', deviceId: null, deviceName: null, ip: null, country: null }))
    expect([f.tone, f.reason, f.source]).toEqual(['ok', null, null])
  })

  it('the PC turning off without a press stands out', () => {
    const f = formatEntry(e({ action: 'pc_off', deviceId: null, deviceName: null, ip: null, country: null, detail: 'not_clicker' }))
    expect([f.title, f.tone, f.reason]).toEqual(['PC turned off', 'warn', 'Not from Clicker'])
  })

  it('a forced press while on reads as Shut down', () => {
    expect(formatEntry(e({ detail: 'forced' })).title).toBe('Shut down')
  })

  it('denied press shows the reason and a danger tone', () => {
    const f = formatEntry(e({ result: 'denied', detail: 'cooldown' }))
    expect(f.tone).toBe('danger')
    expect(f.title).toBe('Power on — refused')
    expect(f.reason).toBe('Pressed again too soon')
  })

  it('a PIN change or removal tried while locked reads as refused', () => {
    expect(formatEntry(e({ action: 'pin_change', result: 'locked', detail: 'pin_locked' })).title).toBe('PIN change — refused')
    expect(formatEntry(e({ action: 'device_revoke', result: 'locked', detail: 'pin_locked' })).title).toBe('Device removal — refused')
  })

  it('a row names the device and the time', () => {
    expect(formatEntry(base)).toMatchObject({ source: 'Pixel 8', time: '2:02 PM' })
  })

  it('a row without a device falls back to the IP', () => {
    expect(formatEntry(e({ action: 'access_rejected', deviceName: null })).source).toBe('112.198.1.2')
    expect(formatEntry(e({ deviceName: null, userAgent: 'cli', ip: null })).source).toBe('Pi command line')
    expect(formatEntry(e({ action: 'service_started', deviceName: null, ip: null })).source).toBeNull()
  })

  it('security events use the warn tone', () => {
    expect(formatEntry(e({ action: 'pin_failed', result: 'denied' })).tone).toBe('warn')
  })
})

describe('entryDetails', () => {
  it('events the Pi only noticed have no result', () => {
    const labels = entryDetails(e({ action: 'pc_off', deviceName: null, ip: null, country: null, detail: 'not_clicker' })).map((r) => r.label)
    expect(labels).toEqual(['When', 'Details'])
  })

  const now = new Date(2026, 11, 6, 15, 0)

  it('lists everything known about the entry', () => {
    expect(entryDetails(e({ result: 'denied', detail: 'cooldown', userAgent: 'Chrome' }), now)).toEqual([
      { label: 'When', value: 'Today at 2:02 PM' },
      { label: 'Result', value: 'Refused' },
      { label: 'Details', value: 'Pressed again too soon' },
      { label: 'Device', value: 'Pixel 8' },
      { label: 'Country', value: 'Philippines' },
      { label: 'IP address', value: '112.198.1.2' },
      { label: 'Browser', value: 'Chrome' },
    ])
  })

  it('leaves out what is missing', () => {
    const rows = entryDetails(e({ action: 'pair', deviceId: null, deviceName: null, ip: null, country: null }), now)
    expect(rows.map((r) => r.label)).toEqual(['When', 'Result'])
  })
})

describe('groupByDay', () => {
  it('groups by local day, keeping order', () => {
    const now = new Date(2026, 11, 6, 15, 0)
    const groups = groupByDay(
      [
        e({ id: 3, at: new Date(2026, 11, 6, 9, 0).toISOString() }),
        e({ id: 2, at: new Date(2026, 11, 5, 23, 59).toISOString() }),
        e({ id: 1, at: new Date(2026, 11, 5, 0, 1).toISOString() }),
      ],
      now,
    )
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ['Today', [3]],
      ['Yesterday', [2, 1]],
    ])
  })
})
