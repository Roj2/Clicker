import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LOGIN_EXPIRED_EVENT } from '../lib/api'
import { SessionProvider } from '../lib/session'
import { fakeNative } from '../test/fakeNative'
import { AppShell } from './AppShell'

const renderAt = (path: string) => render(
  <SessionProvider>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<p>home screen</p>} />
          <Route path="settings" element={<p>settings screen</p>} />
          <Route path="settings/licenses" element={<p>licenses screen</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  </SessionProvider>,
)

describe('AppShell', () => {
  afterEach(() => { delete window.clickerApp; vi.restoreAllMocks() })

  it('back goes to Home first, then lets the app close', () => {
    renderAt('/settings')
    let handled
    act(() => { handled = window.__clickerBack?.() })
    expect(handled).toBe(true)
    expect(screen.getByText('home screen')).toBeInTheDocument()
    expect(window.__clickerBack?.()).toBe(false)
  })

  it('back from the licenses page returns to Settings', () => {
    renderAt('/settings/licenses')
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page')
    act(() => { window.__clickerBack?.() })
    expect(screen.getByText('settings screen')).toBeInTheDocument()
  })

  it('in the app, logging in again goes through the app', () => {
    const app = fakeNative(() => ({ ok: true }))
    renderAt('/')
    act(() => { window.dispatchEvent(new Event(LOGIN_EXPIRED_EVENT)) })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(app.sent.map((s) => s.type)).toEqual(['checkUpdate', 'reconnect'])
  })
})
