import { useEffect, useRef } from 'react'
import { Button } from '../../components/Button'

interface Props {
  loading: boolean
  error: string | null
  onLoad: () => void
}

export function LoadMore({ loading, error, onLoad }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || loading || error || typeof IntersectionObserver === 'undefined') return
    // rootMargin only works against the element that really scrolls, which is <main>, not the page.
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && onLoad(), {
      root: el.closest('main'),
      rootMargin: '0px 0px 240px 0px',
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [loading, error, onLoad])

  return (
    <div ref={ref} className="mt-4 flex flex-col items-center gap-2">
      {error && <p role="alert" className="text-center text-[14px] text-danger">{error}</p>}
      <Button variant="secondary" className="w-full" onClick={onLoad} aria-busy={loading}>
        {loading ? 'Loading…' : error ? 'Try again' : 'Load more'}
      </Button>
    </div>
  )
}
