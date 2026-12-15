import { ChevronRightIcon } from '@heroicons/react/24/outline'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, type AuditEntry } from '../../lib/api'
import { EntryRow } from '../activity/EntryRow'
import { EntrySheet } from '../activity/EntrySheet'
import { useEntrySheet } from '../activity/useEntrySheet'

export function RecentList({ refreshKey }: { refreshKey: unknown }) {
  const [items, setItems] = useState<AuditEntry[] | null>(null)
  const { show, sheetProps } = useEntrySheet()

  useEffect(() => {
    let live = true
    api.audit({ limit: 3, kind: 'home' }).then((r) => live && setItems(r.items)).catch(() => live && setItems([]))
    return () => {
      live = false
    }
  }, [refreshKey])

  if (!items?.length) return null
  return (
    <section aria-label="Recent activity" className="mt-7">
      <h2 className="mb-2 px-1 text-[13px] font-semibold tracking-wide text-muted uppercase">Recent</h2>
      <ul className="overflow-hidden rounded-lg bg-surface">
        {items.map((e) => <EntryRow key={e.id} entry={e} onSelect={show} />)}
        <li className="border-t border-separator">
          <Link to="/activity" className="flex min-h-12 items-center justify-between px-4 text-[16px] text-accent">
            See all activity
            <ChevronRightIcon className="size-4" aria-hidden />
          </Link>
        </li>
      </ul>
      <EntrySheet {...sheetProps} />
    </section>
  )
}
