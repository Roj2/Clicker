import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LicensesScreen } from './LicensesScreen'

const data = {
  texts: ['MIT License text'],
  groups: [
    { title: 'Web app', packages: [{ name: 'react', version: '19.3.1', license: 'MIT', text: 0 }, { name: 'odd', version: '1.0.0', license: 'ISC', text: null }] },
    { title: 'Android app', packages: [{ name: 'tauri', version: '2.13.0', license: 'Apache-2.0 OR MIT', text: 0 }] },
  ],
}

const respond = (body: unknown, ok = true) => vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok, json: async () => body } as Response)
const renderPage = () => render(<MemoryRouter><LicensesScreen /></MemoryRouter>)

describe('LicensesScreen', () => {
  afterEach(() => vi.restoreAllMocks())

  it('lists the packages by group', async () => {
    respond(data)
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Web app' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Android app' })).toBeInTheDocument()
    const row = screen.getByRole('button', { name: /react/ })
    expect(row).toHaveTextContent('19.3.1')
    expect(row).toHaveTextContent('MIT')
  })

  it('shows a license text when a package is tapped', async () => {
    respond(data)
    renderPage()
    const row = await screen.findByRole('button', { name: /react/ })
    expect(row).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(row)
    expect(row).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('MIT License text')).toBeVisible()
    expect(screen.getByRole('region', { name: 'react license' })).toHaveAttribute('tabindex', '0')
    fireEvent.click(screen.getByRole('button', { name: /odd/ }))
    expect(screen.getByText('No license text included')).toBeVisible()
  })

  it('offers to try again when the list cannot load', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'))
    renderPage()
    expect(await screen.findByText('Could not load the licenses.')).toBeInTheDocument()
    fetch.mockResolvedValue({ ok: true, json: async () => data } as Response)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Web app' })).toBeInTheDocument()
  })
})
