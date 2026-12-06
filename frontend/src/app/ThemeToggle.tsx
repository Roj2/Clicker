import { MoonIcon, SunIcon } from '@heroicons/react/24/outline'
import { useTheme } from '../lib/theme'

export function ThemeToggle() {
  const { resolved, setMode } = useTheme()
  const next = resolved === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      onClick={() => setMode(next)}
      aria-label={`Switch to ${next} mode`}
      className="grid size-11 place-items-center rounded-full bg-surface text-text active:bg-surface-2"
    >
      {resolved === 'dark' ? <SunIcon className="size-[22px]" aria-hidden /> : <MoonIcon className="size-[22px]" aria-hidden />}
    </button>
  )
}
