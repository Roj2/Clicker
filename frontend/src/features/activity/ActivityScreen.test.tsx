import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, type AuditEntry } from '../../lib/api'
import { ActivityScreen } from './ActivityScreen'

const entry = (id: number, over: Partial<AuditEntry> = {}): AuditEntry => ({
  id, at: new Date(2026, 11, 6, 14, 2).toISOString(), deviceId: 'd', deviceName: `Phone ${id}`, action: 'power_press',
  result: 'ok', ip: '2001:db8:4108:26eb::1', country: 'PH', userAgent: 'Chrome', detail: null, ...over,
})

describe('ActivityScreen', () => {
  afterEach(() => vi.restoreAllMocks())

  it('loads 30 entries, then adds older ones below', async () => {
    const audit = vi.spyOn(api, 'audit')
      .mockResolvedValueOnce({ items: [entry(9)], nextBefore: 9 })
      .mockResolvedValueOnce({ items: [entry(8)], nextBefore: null })
    render(<ActivityScreen />)
    expect(await screen.findByText('Phone 9')).toBeInTheDocument()
    expect(audit).toHaveBeenLastCalledWith({ before: null, limit: 30, kind: 'all' })

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await screen.findByText('Phone 8')).toBeInTheDocument()
    expect(screen.getByText('Phone 9')).toBeInTheDocument()
    expect(audit).toHaveBeenLastCalledWith({ before: 9, limit: 30, kind: 'all' })
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('keeps the list when loading more fails, and can retry from the same place', async () => {
    const audit = vi.spyOn(api, 'audit')
      .mockResolvedValueOnce({ items: [entry(9)], nextBefore: 9 })
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ items: [entry(8)], nextBefore: null })
    render(<ActivityScreen />)
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load activity.')
    expect(screen.getByText('Phone 9')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Phone 8')).toBeInTheDocument()
    expect(audit).toHaveBeenLastCalledWith({ before: 9, limit: 30, kind: 'all' })
  })

  it('offers a retry when the first load fails', async () => {
    vi.spyOn(api, 'audit')
      .mockRejectedValueOnce(new ApiError('server', 500, 'Server problem.'))
      .mockResolvedValueOnce({ items: [entry(9)], nextBefore: null })
    render(<ActivityScreen />)
    expect(await screen.findByText('Server problem.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Phone 9')).toBeInTheDocument()
  })

  it('ignores a slow answer for the previous filter', async () => {
    let answerAll: (v: { items: AuditEntry[]; nextBefore: null }) => void = () => {}
    vi.spyOn(api, 'audit').mockImplementation(({ kind }) =>
      kind === 'all'
        ? new Promise((resolve) => { answerAll = resolve })
        : Promise.resolve({ items: [entry(5, { action: 'pin_failed' })], nextBefore: null }))
    render(<ActivityScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'Security' }))
    expect(await screen.findByText('Phone 5')).toBeInTheDocument()
    await act(async () => answerAll({ items: [entry(9)], nextBefore: null }))
    expect(screen.queryByText('Phone 9')).not.toBeInTheDocument()
    expect(screen.getByText('Phone 5')).toBeInTheDocument()
  })

  it('shows the full details of a tapped entry', async () => {
    vi.spyOn(api, 'audit').mockResolvedValue({ items: [entry(9)], nextBefore: null })
    render(<ActivityScreen />)
    fireEvent.click(await screen.findByRole('button', { name: /Power on/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Power on' })
    expect(within(sheet).getByText('2001:db8:4108:26eb::1')).toBeInTheDocument()
    expect(within(sheet).getByText('Philippines')).toBeInTheDocument()
  })
})
