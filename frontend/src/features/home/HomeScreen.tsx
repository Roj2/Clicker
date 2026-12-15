import { ExclamationTriangleIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { useEffect, useState } from 'react'
import { PageTitle } from '../../app/PageTitle'
import { ThemeToggle } from '../../app/ThemeToggle'
import { Button } from '../../components/Button'
import { PinSheet } from '../../components/PinSheet'
import { Sheet } from '../../components/Sheet'
import { api } from '../../lib/api'
import { formatSince } from '../../lib/format'
import { HoldToConfirm } from './HoldToConfirm'
import { PowerButton, type Visual } from './PowerButton'
import { RecentList } from './RecentList'
import { pressNotice, timeoutMessage } from './homeText'
import { useStatus } from './useStatus'

const CONNECTION_LOST = 'Connection lost. The press may still have gone through, so check your PC’s status before trying again.'

type OpenSheet = null | 'press' | 'force-warn' | 'force-pin'

const PILL: Record<Visual, { text: string; tone: string }> = {
  off: { text: 'Off', tone: 'bg-off-soft text-off' },
  on: { text: 'On', tone: 'bg-on-soft text-on' },
  unknown: { text: 'Unknown', tone: 'bg-unknown-soft text-unknown' },
  starting: { text: 'Starting…', tone: 'bg-unknown-soft text-unknown' },
  stopping: { text: 'Shutting down…', tone: 'bg-unknown-soft text-unknown' },
}

function useCountdown(seconds: number | null | undefined) {
  const [readyAt, setReadyAt] = useState<number | null>(null)
  const [, tick] = useState(0)
  useEffect(() => setReadyAt(seconds ? Date.now() + seconds * 1000 : null), [seconds])
  useEffect(() => {
    if (!readyAt) return
    const t = setInterval(() => (Date.now() >= readyAt ? setReadyAt(null) : tick((n) => n + 1)), 500)
    return () => clearInterval(t)
  }, [readyAt])
  return readyAt ? Math.max(1, Math.ceil((readyAt - Date.now()) / 1000)) : 0
}

export function HomeScreen() {
  const { status, error, phase, waitedFor, expect, dismiss, refresh } = useStatus()
  const [sheet, setSheet] = useState<OpenSheet>(null)
  // Fixed when the sheet opens: the PC can turn on or off while the PIN is typed, and the press
  // must not become the opposite action.
  const [shutDown, setShutDown] = useState(false)
  const [notice, setNoticeText] = useState<string | null>(null)
  const [noticeFor, setNoticeFor] = useState<string | null | undefined>(undefined)
  const setNotice = (text: string) => {
    setNoticeText(text)
    setNoticeFor(status?.since)
  }
  const cooldown = useCountdown(status?.cooldownRemaining)

  const pc = status?.pc ?? 'unknown'
  const visual: Visual = phase === 'starting' ? 'starting' : phase === 'stopping' ? 'stopping' : pc
  const isOn = pc === 'on'
  const label = visual === 'starting' ? 'Starting…' : visual === 'stopping' ? 'Shutting down…' : isOn ? 'Shut down' : 'Power on'
  const showNotice = notice !== null && (phase === 'starting' || phase === 'stopping' || (pc === 'unknown' && noticeFor === status?.since))
  const blocked = !status || status.busy || cooldown > 0 || phase === 'starting' || phase === 'stopping'

  // With the PC state unknown there is nothing to wait for, so the note stays until the next
  // status change instead of a "starting…" spinner that can only time out.
  async function press(pin: string) {
    await api.press(pin, shutDown)
    navigator.vibrate?.(15)
    setSheet(null)
    setNotice(pressNotice('press', shutDown ? 'on' : pc))
    if (pc !== 'unknown') expect(shutDown ? 'off' : 'on')
    refresh()
  }

  async function hold(pin: string) {
    await api.hold(pin)
    navigator.vibrate?.(15)
    setSheet(null)
    setNotice(pressNotice('hold', pc))
    if (pc !== 'unknown') expect('off')
    refresh()
  }

  return (
    <>
      <PageTitle action={<ThemeToggle />}>Clicker</PageTitle>

      {error && (
        <div role="alert" className="mb-4 flex items-start gap-3 rounded-lg bg-danger-soft px-4 py-3 text-[15px] text-danger">
          <ExclamationTriangleIcon className="mt-0.5 size-5 flex-none" aria-hidden />
          <span>{error}</span>
        </div>
      )}

      <section aria-label="PC power" className="flex flex-col items-center gap-6 rounded-[var(--radius-xl)] bg-surface px-5 pt-5 pb-6">
        <div className="flex w-full items-center justify-between">
          <span className={`inline-flex items-center gap-2 rounded-full py-1.5 pr-3 pl-2.5 text-[14px] font-semibold ${PILL[visual].tone}`} role="status">
            <span className={`size-2 rounded-full bg-current ${visual === 'starting' || visual === 'stopping' ? 'animate-pulse' : ''}`} aria-hidden />
            {status ? PILL[visual].text : 'Checking…'}
          </span>
          <span className="text-[14px] text-muted">{phase === 'idle' ? formatSince(status?.since ?? null) : ''}</span>
        </div>

        <PowerButton visual={visual} label={!status ? 'Checking…' : cooldown && phase === 'idle' ? `Ready in ${cooldown} s` : label} disabled={blocked} onPress={() => { setShutDown(isOn); setSheet('press') }} />

        {pc === 'unknown' && status && phase === 'idle' && (
          <p className="-mt-2 text-center text-[14px] text-muted">Can’t see the PC, so its state is unknown.</p>
        )}
        <p className="-mt-2 text-center text-[14px] text-muted empty:hidden" role="status">{showNotice ? notice : ''}</p>

        <Button variant="plain" className="-mt-2 min-h-10" onClick={() => setSheet('force-warn')} disabled={!status || status.busy || cooldown > 0}>
          More options
        </Button>
      </section>

      {phase === 'no_response' && (
        <div role="alert" className="mt-4 flex items-start gap-3 rounded-lg bg-unknown-soft px-4 py-3 text-[15px] text-unknown">
          <ExclamationTriangleIcon className="mt-0.5 size-5 flex-none" aria-hidden />
          <span className="flex-1">{timeoutMessage(waitedFor ?? 'on')}</span>
          <button type="button" onClick={dismiss} aria-label="Dismiss" className="-m-1 p-1"><XMarkIcon className="size-5" aria-hidden /></button>
        </div>
      )}

      <RecentList refreshKey={`${status?.pc}-${phase}-${status?.since}`} />

      <PinSheet
        open={sheet === 'press'}
        onOpenChange={(o) => !o && setSheet(null)}
        title={shutDown ? 'Shut down your PC?' : 'Turn on your PC?'}
        description={shutDown ? 'Windows will close your apps and shut down. Enter your PIN.' : 'Enter your PIN to press the power button.'}
        onSubmit={press}
        connectionLost={CONNECTION_LOST}
      />

      <Sheet
        open={sheet === 'force-warn'}
        onOpenChange={(o) => !o && setSheet(null)}
        title="Force off"
        description="Holds the power button for 6 seconds. Use this only if the PC is frozen — unsaved work will be lost."
      >
        <div className="flex flex-col gap-3">
          <HoldToConfirm label="Hold to force off" onConfirm={() => setSheet('force-pin')} />
          <Button variant="secondary" onClick={() => setSheet(null)}>Cancel</Button>
        </div>
      </Sheet>

      <PinSheet
        open={sheet === 'force-pin'}
        onOpenChange={(o) => !o && setSheet(null)}
        title="Confirm force off"
        description="Enter your PIN to hold the power button for 6 seconds."
        onSubmit={hold}
        connectionLost={CONNECTION_LOST}
      />
    </>
  )
}
