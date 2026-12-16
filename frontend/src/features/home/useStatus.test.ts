import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, type Status } from '../../lib/api'
import { useStatus } from './useStatus'

const off: Status = { pc: 'off', since: null, busy: false, cooldownRemaining: null }
const on: Status = { ...off, pc: 'on' }

async function flush() {
  await act(async () => {
    await Promise.resolve()
  })
}

describe('useStatus', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('polls every 5 s', async () => {
    const spy = vi.spyOn(api, 'status').mockResolvedValue(off)
    renderHook(() => useStatus())
    await flush()
    expect(spy).toHaveBeenCalledTimes(1)
    await act(async () => vi.advanceTimersByTimeAsync(5000))
    expect(spy).toHaveBeenCalledTimes(2)
  })

  it('expect(on) reports starting, polls every 2 s, then settles on', async () => {
    const spy = vi.spyOn(api, 'status').mockResolvedValue(off)
    const { result } = renderHook(() => useStatus())
    await flush()
    act(() => result.current.expect('on'))
    expect(result.current.phase).toBe('starting')
    await act(async () => vi.advanceTimersByTimeAsync(2000))
    expect(spy).toHaveBeenCalledTimes(2)
    spy.mockResolvedValue(on)
    await act(async () => vi.advanceTimersByTimeAsync(2000))
    expect(result.current.status?.pc).toBe('on')
    expect(result.current.phase).toBe('idle')
  })

  it('expect(on) times out at 90 s', async () => {
    vi.spyOn(api, 'status').mockResolvedValue(off)
    const { result } = renderHook(() => useStatus())
    await flush()
    act(() => result.current.expect('on'))
    await act(async () => vi.advanceTimersByTimeAsync(89_000))
    expect(result.current.phase).toBe('starting')
    await act(async () => vi.advanceTimersByTimeAsync(2_000))
    expect(result.current.phase).toBe('no_response')
  })

  it('remembers what it was waiting for when it times out', async () => {
    vi.spyOn(api, 'status').mockResolvedValue(on)
    const { result } = renderHook(() => useStatus())
    await flush()
    act(() => result.current.expect('off'))
    await act(async () => vi.advanceTimersByTimeAsync(91_000))
    expect(result.current.phase).toBe('no_response')
    expect(result.current.waitedFor).toBe('off')
  })

  it('expect(off) reports stopping', async () => {
    vi.spyOn(api, 'status').mockResolvedValue(on)
    const { result } = renderHook(() => useStatus())
    await flush()
    act(() => result.current.expect('off'))
    expect(result.current.phase).toBe('stopping')
  })

  it('a network failure is reported and cleared on recovery', async () => {
    const spy = vi.spyOn(api, 'status').mockRejectedValue(new ApiError('network', 0, 'No internet connection.'))
    const { result } = renderHook(() => useStatus())
    await flush()
    expect(result.current.error).toMatch(/No internet connection/)
    spy.mockResolvedValue(off)
    await act(async () => vi.advanceTimersByTimeAsync(5000))
    expect(result.current.error).toBeNull()
    expect(result.current.status?.pc).toBe('off')
  })

  it('checks again as soon as the phone comes back online', async () => {
    const spy = vi.spyOn(api, 'status').mockRejectedValue(new ApiError('network', 0, 'No internet connection.'))
    const { result } = renderHook(() => useStatus())
    await flush()
    spy.mockResolvedValue(on)
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await flush()
    expect(result.current.error).toBeNull()
    expect(result.current.status?.pc).toBe('on')
  })

  it('an extra check while one is in flight does not start a second polling loop', async () => {
    const pending: ((s: Status) => void)[] = []
    const spy = vi.spyOn(api, 'status').mockImplementation(() => new Promise((r) => pending.push(r)))
    renderHook(() => useStatus())
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await act(async () => { pending.forEach((r) => r(off)) })
    spy.mockResolvedValue(off)
    const before = spy.mock.calls.length
    await act(async () => vi.advanceTimersByTimeAsync(5000))
    expect(spy.mock.calls.length - before).toBe(1)
  })

  it('stops polling after unmount, even with a request in flight', async () => {
    let resolve: (s: Status) => void = () => {}
    const spy = vi.spyOn(api, 'status').mockImplementation(() => new Promise((r) => (resolve = r)))
    const { unmount } = renderHook(() => useStatus())
    unmount()
    await act(async () => resolve(off))
    await act(async () => vi.advanceTimersByTimeAsync(20_000))
    expect(spy).toHaveBeenCalledTimes(1)
  })
})
