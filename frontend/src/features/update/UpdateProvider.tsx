import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { callNative, isNative } from '../../lib/native'
import { readCheck, type UpdateInfo } from './release'
import { UpdateContext, type CheckStatus } from './useUpdate'

/** Null when the app is too old to check. Throws when GitHub can't be reached. */
async function ask(): Promise<UpdateInfo | null> {
  let answer: string | null
  try {
    answer = await callNative('checkUpdate')
  } catch {
    return null
  }
  return readCheck(answer)
}

export function UpdateProvider({ children }: { children: ReactNode }) {
  // Apps from before 0.2.5 refuse checkUpdate; they can only be updated by hand.
  const [supported, setSupported] = useState(isNative)
  const [current, setCurrent] = useState<string | null>(null)
  const [available, setAvailable] = useState<string | null>(null)
  const [status, setStatus] = useState<CheckStatus>('idle')

  const apply = useCallback((info: UpdateInfo | null) => {
    if (!info) return setSupported(false)
    setCurrent(info.current)
    setAvailable(info.available)
  }, [])

  useEffect(() => {
    // Quietly at launch: being offline is no reason to show an error nobody asked for.
    if (isNative()) ask().then(apply, () => {})
  }, [apply])

  const check = useCallback(async () => {
    setStatus('checking')
    try {
      const info = await ask()
      apply(info)
      setStatus(info && !info.available ? 'latest' : 'idle')
      return !!info?.available
    } catch {
      setStatus('failed')
      return false
    }
  }, [apply])

  const download = useCallback(async () => {
    if (available) await callNative('downloadUpdate', available)
  }, [available])

  const value = useMemo(
    () => ({ supported, current, available, status, check, download }),
    [supported, current, available, status, check, download],
  )
  return <UpdateContext.Provider value={value}>{children}</UpdateContext.Provider>
}
