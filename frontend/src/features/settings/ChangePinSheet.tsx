import { useEffect, useState } from 'react'
import { PinPad } from '../../components/PinPad'
import { Sheet } from '../../components/Sheet'
import { api, ApiError } from '../../lib/api'

type Step = 'current' | 'new' | 'repeat'

const TEXT: Record<Step, string> = {
  current: 'Enter your current PIN.',
  new: 'Choose a new 6-digit PIN.',
  repeat: 'Enter the new PIN again.',
}

export function ChangePinSheet({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const [step, setStep] = useState<Step>('current')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setStep('current')
      setMessage(null)
    }
  }, [open])

  async function complete(pin: string) {
    setMessage(null)
    if (step === 'current') {
      setCurrent(pin)
      setStep('new')
      setShake((s) => s + 1)
      return
    }
    if (step === 'new') {
      setNext(pin)
      setStep('repeat')
      setShake((s) => s + 1)
      return
    }
    if (pin !== next) {
      setMessage('The PINs didn’t match. Choose a new PIN again.')
      setStep('new')
      setShake((s) => s + 1)
      return
    }
    setBusy(true)
    try {
      await api.changePin(current, pin)
      onDone()
    } catch (e) {
      const err = e instanceof ApiError ? e : null
      setMessage(
        err?.code === 'pin_invalid' ? `Current PIN is wrong. ${err.remaining} ${err.remaining === 1 ? 'try' : 'tries'} left.`
          : err?.code === 'pin_locked' ? 'Too many wrong PINs. Try again later.'
          : err?.message ?? 'Could not change the PIN.',
      )
      setStep('current')
      setShake((s) => s + 1)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Change PIN" description={TEXT[step]}>
      <p className="mb-4 min-h-5 text-center text-[14px] font-medium text-danger" role="alert">{message ?? ''}</p>
      <PinPad key={step} disabled={busy} shake={shake} onComplete={complete} />
    </Sheet>
  )
}
