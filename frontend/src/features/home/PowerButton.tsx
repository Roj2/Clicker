import { PowerIcon } from '@heroicons/react/24/outline'

export type Visual = 'off' | 'on' | 'unknown' | 'starting' | 'stopping'

interface Props {
  visual: Visual
  label: string
  disabled?: boolean
  onPress: () => void
}

export function PowerButton({ visual, label, disabled, onPress }: Props) {
  return (
    <div className="flex flex-col items-center gap-4">
      <button type="button" onClick={onPress} disabled={disabled} aria-label={label} data-visual={visual} className="power-btn">
        <PowerIcon className="size-14" strokeWidth={1.8} aria-hidden />
      </button>
      <span className="text-[20px] font-semibold" aria-hidden>{label}</span>
    </div>
  )
}
