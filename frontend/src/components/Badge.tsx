// A red count like iOS's. Decorative: the place that shows it also says why in words.
export function Badge({ count, className = '' }: { count: number; className?: string }) {
  return (
    <span aria-hidden className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-badge px-1.5 text-[12px] leading-none font-semibold text-badge-contrast ${className}`}>
      {count}
    </span>
  )
}
