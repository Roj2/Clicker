import { ClockIcon } from '@heroicons/react/24/outline'
import { useState } from 'react'
import { PageTitle } from '../../app/PageTitle'
import { Button } from '../../components/Button'
import { Segmented } from '../../components/Segmented'
import type { AuditKind } from '../../lib/api'
import { EntryRow } from './EntryRow'
import { EntrySheet } from './EntrySheet'
import { groupByDay } from './formatEntry'
import { LoadMore } from './LoadMore'
import { useActivity } from './useActivity'
import { useEntrySheet } from './useEntrySheet'

export function ActivityScreen() {
  const [kind, setKind] = useState<AuditKind>('all')
  const { items, hasMore, loading, error, loadMore } = useActivity(kind)
  const { show, sheetProps } = useEntrySheet()

  return (
    <>
      <PageTitle>Activity</PageTitle>
      <div className="sticky top-0 z-10 -mx-5 -mt-2 mb-2 bg-bg px-5 py-2">
        <Segmented
          fullWidth
          label="Show"
          value={kind}
          onChange={setKind}
          options={[{ value: 'all', label: 'All' }, { value: 'power', label: 'Power' }, { value: 'security', label: 'Security' }]}
        />
      </div>

      {items === null ? (
        error ? (
          <div role="alert" className="flex flex-col items-center gap-3 rounded-lg bg-surface px-6 py-10 text-center">
            <p className="text-[15px] text-danger">{error}</p>
            <Button variant="secondary" onClick={loadMore}>Try again</Button>
          </div>
        ) : (
          <ul aria-label="Loading activity" className="rounded-lg bg-surface">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="flex min-h-15 items-center gap-3 px-4">
                <span className="size-8 animate-pulse rounded-md bg-surface-2" />
                <span className="h-4 flex-1 animate-pulse rounded bg-surface-2" />
              </li>
            ))}
          </ul>
        )
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg bg-surface px-6 py-10 text-center">
          <ClockIcon className="size-8 text-muted" aria-hidden />
          <p className="text-[16px] font-medium">Nothing here yet</p>
          <p className="text-[14px] text-muted">Presses, PIN attempts and pairings will show up here.</p>
        </div>
      ) : (
        <>
          {groupByDay(items).map((g) => (
            <section key={g.key} aria-label={g.label} className="mb-5 last:mb-0">
              <h2 className="px-1 pb-2 text-[13px] font-semibold tracking-wide text-muted uppercase">{g.label}</h2>
              <ul className="overflow-hidden rounded-lg bg-surface">
                {g.items.map((e) => <EntryRow key={e.id} entry={e} onSelect={show} />)}
              </ul>
            </section>
          ))}
          {hasMore && <LoadMore loading={loading} error={error} onLoad={loadMore} />}
        </>
      )}
      <EntrySheet {...sheetProps} />
    </>
  )
}
