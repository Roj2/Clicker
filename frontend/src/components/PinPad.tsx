import { BackspaceIcon } from '@heroicons/react/24/outline'
import { useCallback, useEffect, useRef, useState } from 'react'

interface Props {
  length?: number
  disabled?: boolean
  shake?: number
  onComplete: (pin: string) => void
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del']

export function PinPad({ length = 6, disabled, shake = 0, onComplete }: Props) {
  const [pin, setPinState] = useState('')
  // The ref is the source of truth so a submit never runs inside a state updater
  // (React may run updaters twice, which sent the PIN twice).
  const pinRef = useRef('')
  const setPin = (v: string) => {
    pinRef.current = v
    setPinState(v)
  }

  useEffect(() => {
    if (shake) setPin('')
  }, [shake])

  const press = useCallback(
    (key: string) => {
      if (disabled) return
      const p = pinRef.current
      if (key === 'del') return setPin(p.slice(0, -1))
      if (p.length >= length) return
      const next = p + key
      setPin(next)
      if (next.length === length) onComplete(next)
    },
    [disabled, length, onComplete],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') press('del')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [press])

  return (
    <div className="flex flex-col items-center gap-6">
      <div key={shake} className={`flex gap-3.5 ${shake ? 'pin-shake' : ''}`} role="status" aria-label={`${pin.length} of ${length} digits entered`}>
        {Array.from({ length }, (_, i) => (
          <span key={i} className={`size-3.5 rounded-full border-2 transition-colors ${i < pin.length ? 'border-text bg-text' : 'border-separator'}`} />
        ))}
      </div>
      <div className="grid w-full max-w-[300px] grid-cols-3 gap-3">
        {KEYS.map((k, i) =>
          k === '' ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              disabled={disabled}
              onClick={() => press(k)}
              aria-label={k === 'del' ? 'Delete last digit' : k}
              className="grid h-16 place-items-center rounded-full text-[28px] font-normal text-text transition-colors active:bg-surface-2 disabled:opacity-40 data-[k=del]:text-muted bg-surface"
              data-k={k}
            >
              {k === 'del' ? <BackspaceIcon className="size-7" aria-hidden /> : k}
            </button>
          ),
        )}
      </div>
    </div>
  )
}
