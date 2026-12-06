export type PcState = 'on' | 'off' | 'unknown'
export type AuditKind = 'all' | 'power' | 'security'

export interface Status {
  pc: PcState
  since: string | null
  busy: boolean
  cooldownRemaining: number | null
}

export interface AuditEntry {
  id: number
  at: string
  deviceId: string | null
  deviceName: string | null
  action: string
  result: 'ok' | 'denied' | 'locked' | 'error'
  ip: string | null
  country: string | null
  userAgent: string | null
  detail: string | null
}

export interface DeviceInfo {
  id: string
  name: string
  createdAt: string
  lastSeenAt: string | null
  current: boolean
}

export class ApiError extends Error {
  code: string
  status: number
  retryAfter?: number
  remaining?: number

  constructor(code: string, status: number, message: string, extra: { retryAfter?: number; remaining?: number } = {}) {
    super(message)
    this.code = code
    this.status = status
    this.retryAfter = extra.retryAfter
    this.remaining = extra.remaining
  }
}

const TOKEN_KEY = 'clicker.token'
export const UNAUTHORIZED_EVENT = 'clicker:unauthorized'
export const LOGIN_EXPIRED_EVENT = 'clicker:login-expired'

// Phase 2's Android shell replaces these three with a token it holds in secure storage.
export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}
export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}
export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  // With X-Requested-With, Cloudflare Access answers 401 when its login has expired. Without it,
  // Access redirects to another site, which fetch reports as if the Pi were offline.
  const headers = new Headers({ Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' })
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (body !== undefined) headers.set('Content-Type', 'application/json')

  let res: Response
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new ApiError('network', 0, 'Pi unreachable. Is it powered and online?')
  }

  const data = await res.json().catch(() => null)
  if (res.ok) return data as T

  // The Pi's own errors are always JSON, so a 401 without it came from Cloudflare.
  if (res.status === 401 && typeof data?.error !== 'string') {
    window.dispatchEvent(new Event(LOGIN_EXPIRED_EVENT))
    throw new ApiError('login_expired', 401, 'Your login has expired. Reload the page to log in again.')
  }

  const err = data && typeof data.error === 'string'
    ? new ApiError(data.error, res.status, data.message ?? 'Something went wrong.', { retryAfter: data.retryAfter, remaining: data.remaining })
    : new ApiError(`http_${res.status}`, res.status, 'The Pi answered unexpectedly. Try again in a moment.')

  if (err.code === 'device_unauthorized') {
    clearToken()
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
  }
  throw err
}

export const api = {
  pair: (code: string, deviceName: string, pin?: string) =>
    request<{ deviceToken: string; deviceId: string }>('POST', '/pair', { code, deviceName, ...(pin ? { pin } : {}) }),
  status: () => request<Status>('GET', '/status'),
  press: (pin: string, force = false) => request<{ ok: true }>('POST', '/power/press', { pin, force }),
  hold: (pin: string) => request<{ ok: true }>('POST', '/power/hold', { pin, confirm: true }),
  audit: (opts: { before?: number | null; limit: number; kind?: AuditKind }) => {
    const q = new URLSearchParams({ limit: String(opts.limit), kind: opts.kind ?? 'all' })
    if (opts.before) q.set('before', String(opts.before))
    return request<{ items: AuditEntry[]; nextBefore: number | null }>('GET', `/audit?${q}`)
  },
  devices: () => request<{ items: DeviceInfo[] }>('GET', '/devices'),
  revokeDevice: (id: string, pin: string) => request<{ ok: true }>('POST', `/devices/${encodeURIComponent(id)}/revoke`, { pin }),
  changePin: (currentPin: string, newPin: string) => request<{ ok: true }>('POST', '/pin', { currentPin, newPin }),
}
