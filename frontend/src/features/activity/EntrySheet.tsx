import { Button } from '../../components/Button'
import { Sheet } from '../../components/Sheet'
import type { AuditEntry } from '../../lib/api'
import { entryDetails, formatEntry } from './formatEntry'

interface Props {
  entry: AuditEntry | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function EntrySheet({ entry, open, onOpenChange }: Props) {
  if (!entry) return null
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={formatEntry(entry).title}>
      <dl className="max-h-[55vh] supports-[height:1dvh]:max-h-[55dvh] overflow-y-auto rounded-lg bg-surface px-4">
        {entryDetails(entry).map(({ label, value }) => (
          <div key={label} className="flex gap-4 py-3 [&+&]:border-t [&+&]:border-separator">
            <dt className="w-24 flex-none text-[15px] text-muted">{label}</dt>
            <dd className="min-w-0 flex-1 text-right text-[15px] wrap-anywhere select-text">{value}</dd>
          </div>
        ))}
      </dl>
      <Button variant="primary" className="mt-4 w-full" onClick={() => onOpenChange(false)}>Done</Button>
    </Sheet>
  )
}
