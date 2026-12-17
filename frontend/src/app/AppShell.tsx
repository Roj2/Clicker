import { useEffect, useLayoutEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { UpdateProvider } from '../features/update/UpdateProvider'
import { onBack } from '../lib/back'
import { useSession } from '../lib/session'
import { LoginExpired } from './LoginExpired'
import { TabBar } from './TabBar'

export function AppShell() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { loginExpired } = useSession()
  const scroller = useRef<HTMLElement>(null)

  // <main> outlives the screens, so without this a long Activity scroll carries over to the next tab.
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0
  }, [pathname])

  useEffect(() => onBack(() => {
    if (pathname === '/') return false
    navigate(pathname.startsWith('/settings/') ? '/settings' : '/')
    return true
  }), [pathname, navigate])

  if (loginExpired) return <LoginExpired />

  return (
    <UpdateProvider>
      <div className="flex h-full flex-col pt-[var(--safe-top)]">
        {/* relative: screen-reader-only labels are absolutely positioned, and without a positioned
            parent they sit against the page and make it scroll, which lifts the tab bar. */}
        <main ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable_both-edges]">
          <div className="mx-auto max-w-md px-5 pt-3 pb-8">
            <Outlet />
          </div>
        </main>
        <TabBar />
      </div>
    </UpdateProvider>
  )
}
