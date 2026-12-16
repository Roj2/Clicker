import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, type PcState } from '../../lib/api'
import { ThemeProvider } from '../../lib/theme'
import { HomeScreen } from './HomeScreen'

const status = (pc: PcState) => ({ pc, since: '2026-12-06T09:00:00Z', busy: false, cooldownRemaining: null })
const typePin = () => act(async () => { for (const key of '123456') fireEvent.keyDown(window, { key }) })
const nextPoll = () => act(async () => { await vi.advanceTimersByTimeAsync(5000) })

async function renderHome() {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia
  render(<ThemeProvider><MemoryRouter><HomeScreen /></MemoryRouter></ThemeProvider>)
  await act(async () => { await vi.advanceTimersByTimeAsync(0) })
}

describe('HomeScreen', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(api, 'audit').mockResolvedValue({ items: [], nextBefore: null })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('says Checking until the first status arrives, never Power on', async () => {
    vi.spyOn(api, 'status').mockReturnValue(new Promise(() => {}))
    await renderHome()
    expect(screen.queryByText('Power on')).not.toBeInTheDocument()
    expect(screen.getAllByText('Checking…').length).toBeGreaterThan(0)
  })

  it('Recent leaves out the PC turning on or off after a press', async () => {
    vi.spyOn(api, 'status').mockResolvedValue(status('on'))
    await renderHome()
    expect(api.audit).toHaveBeenCalledWith({ limit: 3, kind: 'home' })
  })

  it.each([
    { opened: 'off', then: 'on', button: 'Power on', title: 'Turn on your PC?', force: false },
    { opened: 'on', then: 'off', button: 'Shut down', title: 'Shut down your PC?', force: true },
  ] as const)('$button keeps its meaning if the PC turns $then while the PIN is typed', async ({ opened, then, button, title, force }) => {
    const poll = vi.spyOn(api, 'status').mockResolvedValue(status(opened))
    const press = vi.spyOn(api, 'press').mockRejectedValue(new ApiError('pc_already_' + then, 409, 'Already ' + then))
    await renderHome()
    fireEvent.click(screen.getByRole('button', { name: button }))
    poll.mockResolvedValue(status(then))
    await nextPoll()
    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument()
    await typePin()
    expect(press).toHaveBeenCalledWith('123456', force)
  })

  it('says the press may have worked when the connection drops', async () => {
    vi.spyOn(api, 'status').mockResolvedValue(status('off'))
    vi.spyOn(api, 'press').mockRejectedValue(new ApiError('network', 0, 'No internet connection.'))
    await renderHome()
    fireEvent.click(screen.getByRole('button', { name: 'Power on' }))
    await typePin()
    expect(screen.getByText(/may still have gone through/)).toBeInTheDocument()
  })
})
