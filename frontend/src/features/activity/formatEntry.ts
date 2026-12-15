import {
  ArrowPathIcon, CheckCircleIcon, ComputerDesktopIcon, DevicePhoneMobileIcon, ExclamationTriangleIcon, KeyIcon,
  LockClosedIcon, NoSymbolIcon, PowerIcon, XCircleIcon,
} from '@heroicons/react/24/outline'
import type { ComponentType, SVGProps } from 'react'
import type { AuditEntry } from '../../lib/api'
import { browserName, countryName, dayKey, dayLabel, formatTime } from '../../lib/format'

type Icon = ComponentType<SVGProps<SVGSVGElement>>
export type Tone = 'ok' | 'warn' | 'danger' | 'neutral'

const ACTIONS: Record<string, { title: string; icon: Icon; security: boolean }> = {
  power_press: { title: 'Power on', icon: PowerIcon, security: false },
  power_hold: { title: 'Force off', icon: PowerIcon, security: false },
  pin_failed: { title: 'Wrong PIN', icon: ExclamationTriangleIcon, security: true },
  pin_locked: { title: 'PIN locked', icon: LockClosedIcon, security: true },
  pair: { title: 'Device paired', icon: CheckCircleIcon, security: false },
  pair_failed: { title: 'Pairing failed', icon: XCircleIcon, security: true },
  device_revoked: { title: 'Device removed', icon: DevicePhoneMobileIcon, security: false },
  pin_changed: { title: 'PIN changed', icon: KeyIcon, security: false },
  pin_change: { title: 'PIN change', icon: KeyIcon, security: true },
  device_revoke: { title: 'Device removal', icon: DevicePhoneMobileIcon, security: true },
  access_rejected: { title: 'Blocked request', icon: NoSymbolIcon, security: true },
  service_started: { title: 'Clicker started', icon: ArrowPathIcon, security: false },
  pc_on: { title: 'PC turned on', icon: ComputerDesktopIcon, security: false },
  pc_off: { title: 'PC turned off', icon: ComputerDesktopIcon, security: false },
}

const NOTICED = ['pc_on', 'pc_off', 'service_started']

const NEEDS_PIN = ['power_press', 'power_hold', 'pin_change', 'device_revoke']

const REASONS: Record<string, string> = {
  cooldown: 'Pressed again too soon',
  busy: 'Another press was running',
  pc_already_on: 'The PC was already on',
  pc_already_off: 'The PC was already off',
  cli: 'Reset on the Pi',
  pin_locked: 'PIN was locked',
  pin_change: 'While changing the PIN',
  device_revoke: 'While removing a device',
  power_press: 'At power on',
  power_hold: 'At force off',
  not_clicker: 'Not from Clicker',
}

export interface FormattedEntry {
  title: string
  icon: Icon
  tone: Tone
  time: string
  source: string | null
  reason: string | null
}

function deviceLabel(e: AuditEntry): string | null {
  return e.deviceName ?? (e.userAgent === 'cli' ? 'Pi command line' : null)
}

export function formatEntry(e: AuditEntry): FormattedEntry {
  const meta = ACTIONS[e.action] ?? { title: e.action, icon: CheckCircleIcon, security: false }
  let title = e.action === 'power_press' && e.detail === 'forced' ? 'Shut down' : meta.title
  const refused = NEEDS_PIN.includes(e.action) && e.result !== 'ok'
  if (refused) title = `${title} — refused`
  const tone: Tone = refused || e.result === 'error' ? 'danger'
    : meta.security || e.detail === 'not_clicker' ? 'warn'
    : e.action === 'service_started' ? 'neutral' : 'ok'
  const source = deviceLabel(e) ?? e.ip
  const reason = e.detail && e.detail !== 'forced' ? (REASONS[e.detail] ?? e.detail) : null
  return { title, icon: meta.icon, tone, time: formatTime(e.at), source, reason }
}

const RESULTS: Record<AuditEntry['result'], string> = { ok: 'Done', denied: 'Refused', locked: 'Locked', error: 'Failed' }

export function entryDetails(e: AuditEntry, now = new Date()): { label: string; value: string }[] {
  const rows: [string, string | null][] = [
    ['When', `${dayLabel(e.at, now)} at ${formatTime(e.at)}`],
    ['Result', NOTICED.includes(e.action) ? null : RESULTS[e.result]],
    ['Details', formatEntry(e).reason],
    ['Device', deviceLabel(e)],
    ['Country', e.country && countryName(e.country)],
    ['IP address', e.ip],
    ['Browser', e.userAgent && e.userAgent !== 'cli' ? browserName(e.userAgent) : null],
  ]
  return rows.flatMap(([label, value]) => (value ? [{ label, value }] : []))
}

export function groupByDay(items: AuditEntry[], now = new Date()) {
  const groups: { key: string; label: string; items: AuditEntry[] }[] = []
  for (const item of items) {
    const key = dayKey(new Date(item.at))
    const last = groups[groups.length - 1]
    if (last?.key === key) last.items.push(item)
    else groups.push({ key, label: dayLabel(item.at, now), items: [item] })
  }
  return groups
}
