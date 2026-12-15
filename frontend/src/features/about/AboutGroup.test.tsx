import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { fakeNative } from '../../test/fakeNative'
import { AboutGroup } from './AboutGroup'

const renderAbout = () => render(<MemoryRouter><AboutGroup /></MemoryRouter>)

describe('AboutGroup', () => {
  afterEach(() => { delete window.clickerApp })

  it('shows the version, author and project links', () => {
    renderAbout()
    expect(screen.getByText('Version')).toBeInTheDocument()
    const author = screen.getByRole('link', { name: /Rogie Tacder/ })
    expect(author).toHaveAttribute('href', 'https://rogie.tacder.dev')
    expect(author).toHaveAttribute('target', '_blank')
    expect(author.getAttribute('rel')).toContain('noopener')
    expect(screen.getByRole('link', { name: /GitHub/ })).toHaveAttribute('href', 'https://github.com/Roj2/clicker')
    expect(screen.getByRole('link', { name: /MIT/ })).toHaveAttribute('href', 'https://github.com/Roj2/clicker/blob/master/LICENSE')
    expect(screen.getByRole('link', { name: /Report a problem/ })).toHaveAttribute('href', 'https://github.com/Roj2/clicker/issues')
  })

  it('links to the open-source licenses page', () => {
    renderAbout()
    expect(screen.getByRole('link', { name: /Open-source licenses/ })).toHaveAttribute('href', '/settings/licenses')
  })

  it('opens links through the app when inside it', () => {
    const app = fakeNative()
    renderAbout()
    const followed = fireEvent.click(screen.getByRole('link', { name: /Rogie Tacder/ }))
    expect(followed).toBe(false)
    expect(app.sent.map(({ type, value }) => [type, value])).toEqual([['openLink', 'author']])
  })
})
