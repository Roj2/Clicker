import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, LOGIN_EXPIRED_EVENT, UNAUTHORIZED_EVENT } from './api'
import { getToken, setToken } from './token'

function respond(status: number, body: unknown) {
  globalThis.fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
}

describe('api', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.restoreAllMocks())

  it('sends the device token and parses JSON', async () => {
    setToken('tok')
    respond(200, { pc: 'off', since: null, busy: false, cooldownRemaining: null })
    const s = await api.status()
    expect(s.pc).toBe('off')
    const [, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer tok')
  })

  it('turns an error body into ApiError', async () => {
    setToken('tok')
    respond(401, { error: 'pin_invalid', message: 'Wrong PIN.', remaining: 3 })
    const err = await api.press('000000').catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ code: 'pin_invalid', status: 401, message: 'Wrong PIN.', remaining: 3 })
  })

  it('passes retryAfter through', async () => {
    setToken('tok')
    respond(429, { error: 'cooldown', message: 'Wait', retryAfter: 6 })
    const err = await api.press('123456').catch((e) => e)
    expect(err.retryAfter).toBe(6)
  })

  it('device_unauthorized clears the token and announces it', async () => {
    setToken('tok')
    const heard = vi.fn()
    window.addEventListener(UNAUTHORIZED_EVENT, heard)
    respond(401, { error: 'device_unauthorized', message: 'nope' })
    await api.status().catch(() => {})
    expect(getToken()).toBeNull()
    expect(heard).toHaveBeenCalledOnce()
  })

  it('an expired Cloudflare login is announced and keeps the device paired', async () => {
    setToken('tok')
    const heard = vi.fn()
    window.addEventListener(LOGIN_EXPIRED_EVENT, heard)
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('<html>401 Unauthorized</html>', { status: 401 }))
    const err = await api.status().catch((e) => e)
    expect(err).toMatchObject({ code: 'login_expired', status: 401 })
    expect(heard).toHaveBeenCalledOnce()
    expect(getToken()).toBe('tok')
    const [, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(new Headers(init.headers).get('X-Requested-With')).toBe('XMLHttpRequest')
  })

  it('a network failure becomes a network ApiError', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    const err = await api.status().catch((e) => e)
    expect(err).toMatchObject({ code: 'network', status: 0 })
  })

  it('a network failure while the phone is offline says to check its connection', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    const err = await api.status().catch((e) => e)
    expect(err.message).toBe("No internet connection. Check your phone's Wi-Fi or mobile data.")
  })

  it('a network failure while the phone is online matches the start screen', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    const err = await api.status().catch((e) => e)
    expect(err.message).toBe("Can't reach Clicker. Check your phone's internet connection. If it works, your Pi may be off or offline.")
  })

  it('a non-JSON error (e.g. a proxy page) still becomes ApiError', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('<html>502</html>', { status: 502 }))
    const err = await api.status().catch((e) => e)
    expect(err).toMatchObject({ code: 'http_502', status: 502 })
  })

  it.each([502, 503, 504, 530])('a non-JSON %i says the Pi may be restarting', async (status) => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('<html>error</html>', { status }))
    const err = await api.status().catch((e) => e)
    expect(err.message).toBe("Can't reach the Pi right now. It may be restarting. Try again in a minute.")
  })

  it('a non-JSON error that is not a server error gets a general message', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('<html>403</html>', { status: 403 }))
    const err = await api.status().catch((e) => e)
    expect(err.message).toBe('Something went wrong on the way to the Pi. Try again in a moment.')
  })
})
