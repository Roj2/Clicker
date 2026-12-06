import { act, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Sheet } from './Sheet'

function Demo() {
  const [open, setOpen] = useState(true)
  return <Sheet open={open} onOpenChange={setOpen} title="Demo">text</Sheet>
}

describe('Sheet', () => {
  it('closes on the back gesture, once', () => {
    render(<Demo />)
    expect(screen.getByRole('dialog', { name: 'Demo' })).toBeInTheDocument()
    let handled
    act(() => { handled = window.__clickerBack?.() })
    expect(handled).toBe(true)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(window.__clickerBack?.()).toBe(false)
  })
})
