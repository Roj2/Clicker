import { PowerIcon } from '@heroicons/react/24/outline'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../components/Button'
import { TextField } from '../../components/TextField'
import { api, ApiError } from '../../lib/api'
import { useSession } from '../../lib/session'
import { defaultDeviceName, formatPairCode } from './pairing'

export function PairScreen() {
  const { signIn } = useSession()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [name, setName] = useState(() => defaultDeviceName(navigator.userAgent))
  const [needsPin, setNeedsPin] = useState(false)
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pinError, setPinError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const codeReady = code.replace('-', '').length === 8

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setPinError(null)
    if (needsPin) {
      if (!/^\d{6}$/.test(pin)) return setPinError('Use exactly 6 digits.')
      if (pin !== pin2) return setPinError('The two PINs don’t match.')
    }
    setBusy(true)
    try {
      const res = await api.pair(code, name.trim() || 'Device', needsPin ? pin : undefined)
      signIn(res.deviceToken)
      navigate('/', { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'pin_required') setNeedsPin(true)
      else if (err instanceof ApiError && err.code === 'pin_format') setPinError(err.message)
      else setError(err instanceof ApiError ? err.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col px-5 pt-[max(var(--safe-top),clamp(3rem,9vh,5.5rem))] pb-[calc(var(--safe-bottom)+2.5rem)] supports-[height:1dvh]:pt-[max(var(--safe-top),clamp(3rem,9dvh,5.5rem))]">
      <div className="mb-8 flex flex-col items-center gap-4 text-center">
        <div className="grid size-16 place-items-center rounded-xl bg-surface text-on shadow-sm">
          <PowerIcon className="size-8" aria-hidden />
        </div>
        <h1 className="text-[28px] leading-tight font-bold tracking-tight">{needsPin ? 'Choose a PIN' : 'Pair this device'}</h1>
        <p className="max-w-xs text-[15px] text-muted">
          {needsPin
            ? 'You’ll enter this PIN every time you power the PC on or off.'
            : <>On the Pi, run <code className="rounded bg-surface px-1.5 py-0.5 text-[14px] text-text">clicker pair</code> and enter the code it shows.</>}
        </p>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        {!needsPin ? (
          <>
            <TextField
              label="Pair code"
              value={code}
              onChange={(e) => setCode(formatPairCode(e.target.value))}
              placeholder="XXXX-XXXX"
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              inputMode="text"
              className="font-mono tracking-[0.2em]"
              error={error}
              autoFocus
            />
            <TextField label="Device name" value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} hint="Shown in the activity log." />
          </>
        ) : (
          <>
            <TextField label="New PIN" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} autoFocus />
            <TextField label="Repeat PIN" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} error={pinError ?? error} />
          </>
        )}
        <Button type="submit" disabled={busy || (!needsPin && !codeReady)} className="mt-2">
          {busy ? 'Pairing…' : needsPin ? 'Save PIN and pair' : 'Pair'}
        </Button>
      </form>
    </main>
  )
}
