import { hourCycle, type HourCycle } from './clock'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function formatTime(iso: string, cycle: HourCycle = hourCycle()): string {
  const d = new Date(iso)
  const h = d.getHours()
  const mm = String(d.getMinutes()).padStart(2, '0')
  if (cycle === 24) return `${String(h).padStart(2, '0')}:${mm}`
  return `${h % 12 || 12}:${mm} ${h < 12 ? 'AM' : 'PM'}`
}

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso)
  const y = new Date(now)
  y.setDate(now.getDate() - 1)
  if (dayKey(d) === dayKey(now)) return 'Today'
  if (dayKey(d) === dayKey(y)) return 'Yesterday'
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() !== now.getFullYear() ? `, ${d.getFullYear()}` : ''}`
}

export function formatSince(iso: string | null, now = new Date()): string {
  if (!iso) return ''
  const label = dayLabel(iso, now)
  if (label === 'Today') return `since ${formatTime(iso)}`
  if (label === 'Yesterday') return `since yesterday ${formatTime(iso)}`
  return `since ${label}`
}

export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code
  } catch {
    // Cloudflare also sends codes that aren't countries, such as T1 for Tor.
    return code
  }
}

// Order matters: Edge, Opera and Samsung Internet also call themselves Chrome, Chrome also says
// Safari, and Android also says Linux.
const BROWSERS: [RegExp, string][] = [
  [/Edg(A|iOS)?\//, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser\//, 'Samsung Internet'], [/(Firefox|FxiOS)\//, 'Firefox'],
  [/(Chrome|CriOS)\//, 'Chrome'], [/Safari\//, 'Safari'],
]
const SYSTEMS: [RegExp, string][] = [
  [/Android/, 'Android'], [/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Windows/, 'Windows'], [/Mac OS X/, 'Mac'], [/Linux/, 'Linux'],
]

export function browserName(userAgent: string): string {
  const find = (list: [RegExp, string][]) => list.find(([pattern]) => pattern.test(userAgent))?.[1]
  const browser = find(BROWSERS)
  const system = find(SYSTEMS)
  return browser && system ? `${browser} on ${system}` : userAgent
}
