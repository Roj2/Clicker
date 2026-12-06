import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'danger' | 'plain'

const styles: Record<Variant, string> = {
  primary: 'bg-text text-bg active:opacity-85',
  secondary: 'bg-surface text-text active:bg-surface-2',
  danger: 'bg-danger-soft text-danger active:opacity-85',
  plain: 'bg-transparent text-accent active:opacity-70',
}

export function Button({ variant = 'primary', className = '', type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 text-[16px] font-semibold transition-[opacity,transform,background-color] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 ${styles[variant]} ${className}`}
      {...props}
    />
  )
}
