import type { ReactNode } from 'react'

export function Group({ title, children, footer }: { title: string; children: ReactNode; footer?: string }) {
  return (
    <section aria-label={title} className="mb-7">
      <h2 className="mb-2 px-1 text-[13px] font-semibold tracking-wide text-muted uppercase">{title}</h2>
      <div className="overflow-hidden rounded-lg bg-surface">{children}</div>
      {footer && <p className="mt-2 px-1 text-[13px] text-muted">{footer}</p>}
    </section>
  )
}
