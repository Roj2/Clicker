import { ClockIcon as ClockOutline, AdjustmentsHorizontalIcon as SettingsOutline, PowerIcon as PowerOutline } from '@heroicons/react/24/outline'
import { ClockIcon, AdjustmentsHorizontalIcon, PowerIcon } from '@heroicons/react/24/solid'
import { NavLink } from 'react-router'

const tabs = [
  { to: '/', label: 'Home', icon: PowerOutline, active: PowerIcon },
  { to: '/activity', label: 'Activity', icon: ClockOutline, active: ClockIcon },
  { to: '/settings', label: 'Settings', icon: SettingsOutline, active: AdjustmentsHorizontalIcon },
]

export function TabBar() {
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
                  {isActive ? <ActiveIcon className="size-6.5" aria-hidden /> : <Icon className="size-6.5" aria-hidden />}
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
