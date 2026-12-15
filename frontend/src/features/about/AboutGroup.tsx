import { ArrowTopRightOnSquareIcon, ChevronRightIcon } from '@heroicons/react/24/outline'
import type { MouseEvent, ReactNode } from 'react'
import { Link } from 'react-router'
import { Group } from '../../components/Group'
import { callNative, isNative } from '../../lib/native'
import { LINKS, type LinkKey } from './links'

const row = 'flex min-h-12 w-full items-center gap-3 px-4 text-left text-[16px] [&+&]:border-t [&+&]:border-separator'

function Outside({ to, label, children }: { to: LinkKey; label: string; children?: ReactNode }) {
  // The app's web view can't open a new tab, so it asks the app to hand the link to the browser.
  const onClick = (event: MouseEvent) => {
    if (!isNative()) return
    event.preventDefault()
    callNative('openLink', to).catch(() => {})
  }
  return (
    <a href={LINKS[to]} target="_blank" rel="noopener noreferrer" onClick={onClick} className={row}>
      <span className="flex-1">{label}</span>
      {children && <span className="text-muted">{children}</span>}
      <ArrowTopRightOnSquareIcon className="size-4 text-muted" aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  )
}

export function AboutGroup() {
  return (
    <Group title="About">
      <div className={`${row} justify-between`}>
        <span>Version</span>
        <span className="text-muted">{import.meta.env.VITE_APP_VERSION ?? 'dev'}</span>
      </div>
      <Outside to="author" label="Author">Rogie Tacder</Outside>
      <Outside to="source" label="Source code">GitHub</Outside>
      <Outside to="license" label="License">MIT</Outside>
      <Outside to="issues" label="Report a problem" />
      <Link to="/settings/licenses" className={row}>
        <span className="flex-1">Open-source licenses</span>
        <ChevronRightIcon className="size-4 text-muted" aria-hidden />
      </Link>
    </Group>
  )
}
