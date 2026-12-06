import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { LOGIN_EXPIRED_EVENT, UNAUTHORIZED_EVENT } from './api'
import { clearToken, getToken, setToken } from './token'

interface SessionValue {
  paired: boolean
  loginExpired: boolean
  signIn: (token: string) => void
  signOut: () => void
}

const SessionContext = createContext<SessionValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [paired, setPaired] = useState(() => getToken() !== null)
  const [loginExpired, setLoginExpired] = useState(false)

  useEffect(() => {
    const onUnauthorized = () => setPaired(false)
    const onLoginExpired = () => setLoginExpired(true)
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    window.addEventListener(LOGIN_EXPIRED_EVENT, onLoginExpired)
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
      window.removeEventListener(LOGIN_EXPIRED_EVENT, onLoginExpired)
    }
  }, [])

  const signIn = useCallback((token: string) => {
    setToken(token)
    setPaired(true)
  }, [])
  const signOut = useCallback(() => {
    clearToken()
    setPaired(false)
  }, [])

  const value = useMemo(() => ({ paired, loginExpired, signIn, signOut }), [paired, loginExpired, signIn, signOut])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside SessionProvider')
  return ctx
}
