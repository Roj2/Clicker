import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, type AuditEntry, type AuditKind } from '../../lib/api'

const PAGE_SIZE = 30

export function useActivity(kind: AuditKind) {
  const [items, setItems] = useState<AuditEntry[] | null>(null)
  const [next, setNext] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Only the newest request may update the list, so a slow answer for the previous filter is dropped.
  const latest = useRef(0)

  const fetchPage = useCallback(async (before: number | null) => {
    const request = ++latest.current
    setLoading(true)
    setError(null)
    try {
      const res = await api.audit({ before, limit: PAGE_SIZE, kind })
      if (request !== latest.current) return
      setItems((prev) => (before === null ? res.items : [...(prev ?? []), ...res.items]))
      setNext(res.nextBefore)
    } catch (e) {
      if (request !== latest.current) return
      setError(e instanceof ApiError ? e.message : 'Could not load activity.')
    }
    setLoading(false)
  }, [kind])

  useEffect(() => {
    setItems(null)
    setNext(null)
    fetchPage(null)
    return () => {
      latest.current++
    }
  }, [fetchPage])

  const loadMore = useCallback(() => {
    if (!loading) fetchPage(next)
  }, [fetchPage, loading, next])

  return { items, hasMore: next !== null, loading, error, loadMore }
}
