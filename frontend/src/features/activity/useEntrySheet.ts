import { useState } from 'react'
import type { AuditEntry } from '../../lib/api'

export function useEntrySheet() {
  // The entry stays set while the sheet slides away, so its text doesn't vanish mid-animation.
  const [entry, setEntry] = useState<AuditEntry | null>(null)
  const [open, setOpen] = useState(false)
  return {
    show: (e: AuditEntry) => { setEntry(e); setOpen(true) },
    sheetProps: { entry, open, onOpenChange: setOpen },
  }
}
