import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeProvider, useTheme } from './theme'

function mockSystemDark(dark: boolean) {
  const listeners: Array<(e: { matches: boolean }) => void> = []
  const mql = {
    matches: dark,
    addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => listeners.push(fn),
    removeEventListener: vi.fn(),
  }
  window.matchMedia = vi.fn().mockReturnValue(mql) as unknown as typeof window.matchMedia
  return (next: boolean) => {
    mql.matches = next
    listeners.forEach((fn) => fn({ matches: next }))
  }
}

function Probe() {
  const { mode, resolved, setMode } = useTheme()
  return (
    <div>
      <span data-testid="mode">{mode}</span>
      <span data-testid="resolved">{resolved}</span>
      <button onClick={() => setMode('dark')}>dark</button>
    </div>
  )
}

describe('theme', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
  })

  it('system follows prefers-color-scheme and reacts to changes', () => {
    const flip = mockSystemDark(false)
    render(<ThemeProvider><Probe /></ThemeProvider>)
    expect(screen.getByTestId('mode')).toHaveTextContent('system')
    expect(document.documentElement.dataset.theme).toBe('light')
    act(() => flip(true))
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('a manual choice persists', () => {
    mockSystemDark(false)
    const { unmount } = render(<ThemeProvider><Probe /></ThemeProvider>)
    act(() => screen.getByRole('button', { name: 'dark' }).click())
    expect(document.documentElement.dataset.theme).toBe('dark')
    unmount()
    render(<ThemeProvider><Probe /></ThemeProvider>)
    expect(screen.getByTestId('mode')).toHaveTextContent('dark')
    expect(screen.getByTestId('resolved')).toHaveTextContent('dark')
  })
})
