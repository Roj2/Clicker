import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { TabBar } from '../../app/TabBar'
import { fakeNative } from '../../test/fakeNative'
import { AboutGroup } from '../about/AboutGroup'
import { UpdateProvider } from './UpdateProvider'

const found = (latest: string, apk = true) => JSON.stringify({ current: '0.2.4', latest, apk })

function renderApp() {
  return render(
    <MemoryRouter>
      <UpdateProvider>
        <AboutGroup />
        <TabBar />
      </UpdateProvider>
    </MemoryRouter>,
  )
}

describe('app updates', () => {
  afterEach(() => { delete window.clickerApp })

  it('shows nothing about updates in a browser', () => {
    renderApp()
    expect(screen.queryByRole('button', { name: /update/i })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument()
  })

  it('hides the update rows in an app too old to check', async () => {
    const app = fakeNative(() => ({ ok: false }))
    renderApp()
    await waitFor(() => expect(app.sent).toHaveLength(1))
    await act(async () => {})
    expect(screen.queryByRole('button', { name: /update/i })).not.toBeInTheDocument()
  })

  it('offers a newer version with a badge on Settings, and downloads it after confirming', async () => {
    const app = fakeNative(({ type }) => (type === 'checkUpdate' ? { ok: true, value: found('v0.2.5') } : { ok: true, value: null }))
    renderApp()
    const row = await screen.findByRole('button', { name: /Software update.*You have 0\.2\.4 · 0\.2\.5 is ready/ })
    expect(row).toHaveTextContent('1')
    expect(screen.getByRole('link', { name: /Settings.*update available/ })).toHaveTextContent('1')
    expect(screen.queryByText('App version')).not.toBeInTheDocument()
    expect(screen.getByText('Pi version')).toBeInTheDocument()

    fireEvent.click(row)
    expect(await screen.findByRole('dialog', { name: 'Update to Clicker 0.2.5?' })).toHaveTextContent(/You have 0\.2\.4\./)
    fireEvent.click(screen.getByRole('button', { name: 'Download' }))
    await waitFor(() => expect(app.sent.map(({ type, value }) => [type, value])).toContainEqual(['downloadUpdate', '0.2.5']))
  })

  it('says so when a manual check finds nothing new', async () => {
    fakeNative(() => ({ ok: true, value: found('v0.2.4') }))
    renderApp()
    const row = await screen.findByRole('button', { name: /Software update/ })
    expect(row).toHaveTextContent('0.2.4')
    fireEvent.click(row)
    expect(await screen.findByText('You have the latest version.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument()
  })

  it('keeps focus on Software update while it checks, and ignores a second tap', async () => {
    const app = fakeNative(() => ({ ok: true, value: found('v0.2.4') }))
    renderApp()
    const button = await screen.findByRole('button', { name: /Software update/ })
    const before = app.sent.length
    button.focus()
    fireEvent.click(button)
    fireEvent.click(button)
    expect(button).not.toBeDisabled()
    expect(document.activeElement).toBe(button)
    await screen.findByText('You have the latest version.')
    expect(app.sent.length - before).toBe(1)
  })

  it('says so when a manual check cannot reach GitHub', async () => {
    let fail = false
    fakeNative(() => ({ ok: true, value: fail ? JSON.stringify({ current: '0.2.4', error: 'offline' }) : found('v0.2.4') }))
    renderApp()
    const check = await screen.findByRole('button', { name: /Software update/ })
    fail = true
    fireEvent.click(check)
    expect(await screen.findByText("Couldn't check for updates. Try again later.")).toBeInTheDocument()
  })
  it('says how long to wait when GitHub is busy', async () => {
    let busy = false
    const retryAt = Math.floor(Date.now() / 1000) + 11 * 60 + 30
    fakeNative(() => ({ ok: true, value: busy ? JSON.stringify({ current: '0.2.6', error: 'busy', retryAt }) : JSON.stringify({ current: '0.2.6', latest: 'v0.2.6', apk: true }) }))
    renderApp()
    const check = await screen.findByRole('button', { name: /Software update/ })
    busy = true
    fireEvent.click(check)
    expect(await screen.findByText('GitHub is busy. Try again in 12 minutes.')).toBeInTheDocument()
  })
})
