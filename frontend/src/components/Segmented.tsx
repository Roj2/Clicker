interface Props<T extends string | number> {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  size?: 'md' | 'sm'
  fullWidth?: boolean
}

export function Segmented<T extends string | number>({ label, options, value, onChange, size = 'md', fullWidth = false }: Props<T>) {
  return (
    <div role="group" aria-label={label} className={`${fullWidth ? 'flex w-full' : 'inline-flex'} rounded-full bg-surface p-1`}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`rounded-full font-medium transition-colors aria-pressed:bg-text aria-pressed:text-bg ${size === 'sm' ? 'min-h-8 px-3 text-[13px]' : 'min-h-11 px-4 text-[15px]'} ${fullWidth ? 'flex-1' : ''} text-muted`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
