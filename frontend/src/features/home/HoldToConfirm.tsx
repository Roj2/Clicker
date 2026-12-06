import { useEffect, useRef, useState } from 'react'

const HOLD_MS = 1500

export function HoldToConfirm({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const [progress, setProgress] = useState(0)
  const start = useRef<number | null>(null)
  const frame = useRef<number | null>(null)

  const stop = () => {
    start.current = null
    if (frame.current) cancelAnimationFrame(frame.current)
    setProgress(0)
  }

  const begin = () => {
    if (start.current !== null) return
    start.current = performance.now()
    const step = (t: number) => {
      if (start.current === null) return
      const p = Math.min(1, (t - start.current) / HOLD_MS)
      setProgress(p)
      if (p >= 1) {
        stop()
        navigator.vibrate?.(30)
        onConfirm()
      } else frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
  }

  useEffect(() => stop, [])

  return (
    <button
      type="button"
      onPointerDown={begin}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && begin()}
      onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && stop()}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={`${label}. Press and hold for 1.5 seconds.`}
      className="relative min-h-14 w-full touch-none overflow-hidden rounded-lg bg-danger-soft text-[16px] font-semibold text-danger select-none"
    >
      <span className="absolute inset-y-0 left-0 bg-danger/20" style={{ width: `${progress * 100}%` }} aria-hidden />
      <span className="relative">{progress > 0 ? 'Keep holding…' : label}</span>
    </button>
  )
}
