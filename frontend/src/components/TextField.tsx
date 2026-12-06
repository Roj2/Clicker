import { useId, type InputHTMLAttributes } from 'react'

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  error?: string | null
}

export function TextField({ label, hint, error, className = '', ...props }: Props) {
  const id = useId()
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="px-1 text-[13px] font-semibold tracking-wide text-muted uppercase">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`min-h-12 rounded-lg border border-transparent bg-surface px-4 text-[17px] text-text placeholder:text-muted/70 focus:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/20 aria-invalid:border-danger ${className}`}
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="px-1 text-[13px] text-danger">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="px-1 text-[13px] text-muted">{hint}</p>
      ) : null}
    </div>
  )
}
