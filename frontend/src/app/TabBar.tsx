import { ClockIcon as ClockOutline, AdjustmentsHorizontalIcon as SettingsOutline, PowerIcon as PowerOutline } from '@heroicons/react/24/outline'
import { ClockIcon, AdjustmentsHorizontalIcon, PowerIcon } from '@heroicons/react/24/solid'
import { NavLink } from 'react-router'
import { Badge } from '../components/Badge'
import { useUpdate } from '../features/update/useUpdate'

const tabs = [
  { to: '/', label: 'Home', icon: PowerOutline, active: PowerIcon },
  { to: '/activity', label: 'Activity', icon: ClockOutline, active: ClockIcon },
  { to: '/settings', label: 'Settings', icon: SettingsOutline, active: AdjustmentsHorizontalIcon },
]

export function TabBar() {
  const { available } = useUpdate()
  return (
    <nav aria-label="Main" className="border-t border-separator bg-surface pb-[var(--safe-bottom)]">
      <ul className="mx-auto grid max-w-md grid-cols-3">
        {tabs.map(({ to, label, icon: Icon, active: ActiveIcon }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex min-h-14 flex-col items-center justify-center gap-0.5 pt-2 pb-1.5 text-[11px] font-medium ${isActive ? 'text-accent' : 'text-muted'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="relative">
                    {isActive ? <ActiveIcon className="size-6.5" aria-hidden /> : <Icon className="size-6.5" aria-hidden />}
                    {to === '/settings' && available && <Badge count={1} className="absolute -top-1.5 -right-2.5 ring-2 ring-surface" />}
                  </span>
                  {label}
                  {to === '/settings' && available && <span className="sr-only">, update available</span>}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
