import type { AuditEntry } from '../../lib/api'
import { formatEntry, type Tone } from './formatEntry'

const TONES: Record<Tone, string> = {
  ok: 'bg-on-soft text-on',
  warn: 'bg-unknown-soft text-unknown',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-off-soft text-off',
}

export function EntryRow({ entry, onSelect }: { entry: AuditEntry; onSelect: (entry: AuditEntry) => void }) {
  const f = formatEntry(entry)
  const Icon = f.icon
  return (
    <li className="[&+&]:border-t [&+&]:border-separator">
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => onSelect(entry)}
        className="flex min-h-15 w-full items-center gap-3 px-4 py-2.5 text-left -outline-offset-2 active:bg-surface-2"
      >
        <span className={`grid size-8 flex-none place-items-center rounded-md ${TONES[f.tone]}`}>
          <Icon className="size-[18px]" strokeWidth={2} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-[16px] font-medium">{f.title}</span>
            <span className="flex-none text-[13px] text-muted tabular-nums">{f.time}</span>
          </span>
          {f.reason && <span className="block truncate text-[14px] text-text/80">{f.reason}</span>}
          {f.source && <span className="block truncate text-[13px] text-muted">{f.source}</span>}
        </span>
      </button>
    </li>
  )
}
