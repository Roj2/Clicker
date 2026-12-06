import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, getToken, setToken } from '../../lib/api'
import { SessionProvider } from '../../lib/session'
import { ThemeProvider } from '../../lib/theme'
import { SettingsScreen } from './SettingsScreen'

function renderSettings() {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia
  return render(
    <ThemeProvider><SessionProvider><MemoryRouter><SettingsScreen /></MemoryRouter></SessionProvider></ThemeProvider>,
  )
}

const devices = {
  items: [
    { id: 'me', name: 'Pixel 8', createdAt: '2026-12-06T09:00:00Z', lastSeenAt: null, current: true },
    { id: 'pc', name: 'Windows PC', createdAt: '2026-12-06T09:10:00Z', lastSeenAt: null, current: false },
  ],
}

describe('SettingsScreen', () => {
  afterEach(() => vi.restoreAllMocks())

  it('lists this device separately from the others', async () => {
    vi.spyOn(api, 'devices').mockResolvedValue(devices)
    renderSettings()
    expect(await screen.findByText('Pixel 8')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove Windows PC' })).toBeInTheDocument()
  })

  it('removing this device clears the token', async () => {
    setToken('tok')
    vi.spyOn(api, 'devices').mockResolvedValue(devices)
    const revoke = vi.spyOn(api, 'revokeDevice').mockResolvedValue({ ok: true })
    renderSettings()
    fireEvent.click(await screen.findByRole('button', { name: 'Unpair this device' }))
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: 'Unpair' })))
    await waitFor(() => expect(revoke).toHaveBeenCalledWith('me'))
    expect(getToken()).toBeNull()
  })

  it('the appearance control switches theme', async () => {
    vi.spyOn(api, 'devices').mockResolvedValue(devices)
    renderSettings()
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})
