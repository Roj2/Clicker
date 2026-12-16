import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, type Status } from '../../lib/api'

export type Phase = 'idle' | 'starting' | 'stopping' | 'no_response'

const IDLE_MS = 5000
const WATCH_MS = 2000
const TIMEOUT_MS = 90_000

export function useStatus() {
  const [status, setStatus] = useState<Status | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [waitedFor, setWaitedFor] = useState<'on' | 'off' | null>(null)
  const watch = useRef<{ target: 'on' | 'off'; until: number } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const alive = useRef(true)

  const tick = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    try {
      const s = await api.status()
      if (!alive.current) return
      setStatus(s)
      setError(null)
      const w = watch.current
      if (w && s.pc === w.target) {
        watch.current = null
        setPhase('idle')
      }
    } catch (e) {
      if (!alive.current) return
      setError(e instanceof ApiError ? e.message : 'Could not reach the Pi.')
    }
    const w = watch.current
    if (w && Date.now() >= w.until) {
      watch.current = null
      setPhase('no_response')
    }
    timer.current = setTimeout(tick, watch.current ? WATCH_MS : IDLE_MS)
  }, [])

  useEffect(() => {
    alive.current = true
    tick()
    window.addEventListener('online', tick)
    return () => {
      alive.current = false
      window.removeEventListener('online', tick)
      if (timer.current) clearTimeout(timer.current)
    }
  }, [tick])

  const expect = useCallback(
    (target: 'on' | 'off') => {
      watch.current = { target, until: Date.now() + TIMEOUT_MS }
      setWaitedFor(target)
      setPhase(target === 'on' ? 'starting' : 'stopping')
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(tick, WATCH_MS)
    },
    [tick],
  )

  const dismiss = useCallback(() => setPhase('idle'), [])

  return { status, error, phase, waitedFor, expect, dismiss, refresh: tick }
}
