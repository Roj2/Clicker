import { describe, expect, it } from 'vitest'
import { pressNotice, timeoutMessage } from './homeText'

describe('timeoutMessage', () => {
  it('waiting for on talks about starting', () => {
    expect(timeoutMessage('on')).toMatch(/didn’t turn on within 90 seconds/)
  })
  it('waiting for off talks about shutting down', () => {
    expect(timeoutMessage('off')).toMatch(/didn’t shut down within 90 seconds/)
  })
})

describe('pressNotice', () => {
  it('an unknown PC cannot be confirmed', () => {
    expect(pressNotice('press', 'unknown')).toBe('Pressed. Clicker can’t see your PC, so it can’t confirm it turned on.')
  })
  it('a known PC is watched', () => {
    expect(pressNotice('press', 'off')).toBe('Pressed. Waiting for your PC to start…')
    expect(pressNotice('press', 'on')).toBe('Shutdown sent. Windows is closing your apps.')
    expect(pressNotice('hold', 'on')).toBe('Force off sent. Waiting for your PC to turn off…')
    expect(pressNotice('hold', 'unknown')).toBe('Force off sent. Clicker can’t see your PC, so it can’t confirm it turned off.')
  })
})
