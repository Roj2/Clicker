import { useEffect, useState } from 'react'
import { PinPad } from '../../components/PinPad'
import { Sheet } from '../../components/Sheet'
import { ApiError } from '../../lib/api'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  onSubmit: (pin: string) => Promise<void>
}

export function PinSheet({ open, onOpenChange, title, description, onSubmit }: Props) {
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [shake, setShake] = useState(0)
  const [lockedUntil, setLockedUntil] = useState<number | null>(null)
  const [, setNow] = useState(Date.now())

  useEffect(() => {
    if (!open) {
      setMessage(null)
      setBusy(false)
    }
  }, [open])

  useEffect(() => {
    if (!lockedUntil) return
    const t = setInterval(() => {
      setNow(Date.now())
      if (Date.now() >= lockedUntil) setLockedUntil(null)
    }, 1000)
    return () => clearInterval(t)
  }, [lockedUntil])

  async function submit(pin: string) {
    setBusy(true)
    setMessage(null)
    try {
      await onSubmit(pin)
    } catch (e) {
      const err = e instanceof ApiError ? e : null
      if (err?.code === 'pin_invalid') {
        setMessage(`Wrong PIN. ${err.remaining} ${err.remaining === 1 ? 'try' : 'tries'} left.`)
      } else if (err?.code === 'pin_locked') {
        setLockedUntil(Date.now() + (err.retryAfter ?? 900) * 1000)
      } else if (err && (err.status === 0 || err.status >= 500)) {
        setMessage('Connection lost. The press may still have gone through, so check your PC’s status before trying again.')
      } else {
        setMessage(err?.message ?? 'Something went wrong.')
      }
      setShake((s) => s + 1)
    } finally {
      setBusy(false)
    }
  }

  const lockLeft = lockedUntil ? Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000)) : 0
  const lockText = lockLeft ? `Too many wrong PINs. Try again in ${Math.floor(lockLeft / 60)}:${String(lockLeft % 60).padStart(2, '0')}.` : null

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <p className="mb-4 min-h-5 text-center text-[14px] font-medium text-danger" role="alert">
        {lockText ?? message ?? ''}
      </p>
      <PinPad disabled={busy || lockLeft > 0} shake={shake} onComplete={submit} />
    </Sheet>
  )
}
