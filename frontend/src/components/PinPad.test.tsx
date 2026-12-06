import { act, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PinPad } from './PinPad'

describe('PinPad', () => {
  it('submits exactly once when the sixth digit is entered, even in StrictMode', async () => {
    const onComplete = vi.fn()
    render(<StrictMode><PinPad onComplete={onComplete} /></StrictMode>)
    for (const d of '123456') fireEvent.click(screen.getByRole('button', { name: d }))
    await act(async () => {})
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(onComplete).toHaveBeenCalledWith('123456')
  })

  it('accepts typed digits and backspace', async () => {
    const onComplete = vi.fn()
    render(<PinPad onComplete={onComplete} />)
    for (const key of ['1', '2', '9', 'Backspace', '3', '4', '5', '6']) fireEvent.keyDown(window, { key })
    await act(async () => {})
    expect(onComplete).toHaveBeenCalledWith('123456')
  })
})
