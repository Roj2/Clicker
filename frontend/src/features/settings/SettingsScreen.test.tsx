import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from '../../lib/api'
import { SessionProvider } from '../../lib/session'
import { ThemeProvider } from '../../lib/theme'
import { getToken, setToken } from '../../lib/token'
import { fakeNative } from '../../test/fakeNative'
import { SettingsScreen } from './SettingsScreen'

function renderSettings() {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia
  return render(
    <ThemeProvider><SessionProvider><MemoryRouter><SettingsScreen /></MemoryRouter></SessionProvider></ThemeProvider>,
  )
}

const typePin = () => act(async () => { for (const key of '123456') fireEvent.keyDown(window, { key }) })

const devices = {
  items: [
    { id: 'me', name: 'Pixel 8', createdAt: '2026-12-06T09:00:00Z', lastSeenAt: null, current: true },
    { id: 'pc', name: 'Windows PC', createdAt: '2026-12-06T09:10:00Z', lastSeenAt: null, current: false },
  ],
}

describe('SettingsScreen', () => {
  afterEach(() => vi.restoreAllMocks())

  it('shows times in 12-hour form until 24-hour is chosen', async () => {
    vi.spyOn(api, 'devices').mockResolvedValue(devices)
    renderSettings()
    const time = (d: Date) => [`${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`,
      `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`]
    const [twelve, twentyFour] = time(new Date(devices.items[0].createdAt))
    expect(await screen.findByText(new RegExp(twelve))).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '24-hour' }))
    expect(screen.getByText(new RegExp(twentyFour))).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '12-hour' }))
    expect(screen.getByRole('button', { name: '12-hour' })).toHaveAttribute('aria-pressed', 'true')
    localStorage.clear()
  })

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
    expect(await screen.findByRole('dialog', { name: 'Unpair this device?' })).toBeInTheDocument()
    expect(revoke).not.toHaveBeenCalled()
    await typePin()
    await waitFor(() => expect(revoke).toHaveBeenCalledWith('me', '123456'))
    expect(getToken()).toBeNull()
  })

  it('a wrong PIN leaves the device paired and the sheet open', async () => {
    setToken('tok')
    vi.spyOn(api, 'devices').mockResolvedValue(devices)
    vi.spyOn(api, 'revokeDevice').mockRejectedValue(new ApiError('pin_invalid', 401, 'Wrong PIN.', { remaining: 4 }))
    renderSettings()
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Windows PC' }))
    await screen.findByRole('dialog', { name: 'Remove Windows PC?' })
    await typePin()
    expect(await screen.findByText('Wrong PIN. 4 tries left.')).toBeInTheDocument()
    expect(getToken()).toBe('tok')
  })

  it('offers to change the address only in the app', async () => {
    vi.spyOn(api, 'devices').mockResolvedValue(devices)
    const browser = renderSettings()
    expect(screen.queryByRole('button', { name: 'Change address' })).not.toBeInTheDocument()
    browser.unmount()
    const app = fakeNative(() => ({ ok: true }))
    renderSettings()
    fireEvent.click(screen.getByRole('button', { name: 'Change address' }))
    expect(app.sent.map((s) => s.type)).toContain('changeAddress')
    delete window.clickerApp
  })

  it('tells the app which theme is showing', async () => {
    vi.spyOn(api, 'devices').mockResolvedValue(devices)
    const app = fakeNative(() => ({ ok: true }))
    renderSettings()
    fireEvent.click(screen.getByRole('button', { name: 'Light' }))
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }))
    expect(app.sent.filter((s) => s.type === 'setTheme').at(-1)?.value).toBe('dark')
    delete window.clickerApp
  })

  it('the appearance control switches theme', async () => {
    vi.spyOn(api, 'devices').mockResolvedValue(devices)
    renderSettings()
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})
