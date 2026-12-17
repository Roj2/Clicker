import { ArrowPathIcon, ChevronRightIcon } from '@heroicons/react/24/outline'
import { useState } from 'react'
import { Badge } from '../../components/Badge'
import { Button } from '../../components/Button'
import { Sheet } from '../../components/Sheet'
import { useUpdate, type CheckStatus } from '../update/useUpdate'
import { row } from './row'

const notes: Record<Exclude<CheckStatus, 'busy'>, string | null> = {
  idle: null,
  checking: 'Checking…',
  latest: 'You have the latest version.',
  failed: "Couldn't check for updates. Try again later.",
}

const busyNote = (minutes: number) => `GitHub is busy. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`

// One row, like iOS Settings → General → Software Update: a badge when a version is ready,
// otherwise the installed version, and a tap checks again.
export function UpdateRows() {
  const { current, available, status, waitMinutes, check, download } = useUpdate()
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)

  const onTap = () => {
    if (available) setOpen(true)
    else if (status !== 'checking') check().then((found) => found && setOpen(true))
  }

  const onDownload = () => {
    setOpen(false)
    download().then(() => setFailed(false), () => setFailed(true))
  }

  const note = available ? `You have ${current} · ${available} is ready` : status === 'busy' ? busyNote(waitMinutes ?? 1) : notes[status]

  return (
    <>
      <button
        type="button"
        className={`${row} py-2.5`}
        // aria-disabled, not disabled: a disabled button drops focus mid-check.
        aria-disabled={status === 'checking'}
        onClick={onTap}
      >
        <span className="flex-1">
          Software update
          <span aria-live="polite" className="block text-[13px] text-muted empty:hidden">{note}</span>
          {failed && <span role="alert" className="block text-[13px] text-danger">Couldn't open the download. Try again.</span>}
        </span>
        {available ? <Badge count={1} /> : current && <span className="text-muted">{current}</span>}
        {/* A chevron opens the update; the circling arrows check again, right here. */}
        {available ? (
          <ChevronRightIcon className="size-4 text-muted" aria-hidden />
        ) : (
          <ArrowPathIcon className={`size-4 text-muted ${status === 'checking' ? 'motion-safe:animate-spin' : ''}`} aria-hidden />
        )}
      </button>

      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={`Update to Clicker ${available ?? ''}?`}
        description={`You have ${current}. Your browser downloads the new version: when it's done, tap Open, then Install. If it says the file might be harmful, tap Download anyway. Clicker stays paired.`}
      >
        <div className="flex flex-col gap-3">
          <Button onClick={onDownload}>Download</Button>
          <Button variant="secondary" onClick={() => setOpen(false)}>Not now</Button>
        </div>
      </Sheet>
    </>
  )
}
