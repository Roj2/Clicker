import type { ReactNode } from 'react'

export function PageTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <header className="mt-2 mb-5 flex items-center justify-between gap-3">
      <h1 className="text-[34px] leading-tight font-bold tracking-tight">{children}</h1>
      {action}
    </header>
  )
}
