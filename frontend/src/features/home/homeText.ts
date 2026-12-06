import type { PcState } from '../../lib/api'

export function timeoutMessage(target: 'on' | 'off'): string {
  return target === 'on'
    ? 'Your PC didn’t turn on within 90 seconds. It may still be starting, or the press didn’t reach it.'
    : 'Your PC didn’t shut down within 90 seconds. It may still be shutting down, or the press didn’t reach it.'
}

export function pressNotice(kind: 'press' | 'hold', pc: PcState): string {
  if (kind === 'hold') {
    return pc === 'unknown'
      ? 'Force off sent. Clicker can’t see your PC, so it can’t confirm it turned off.'
      : 'Force off sent. Waiting for your PC to turn off…'
  }
  if (pc === 'unknown') return 'Pressed. Clicker can’t see your PC, so it can’t confirm it turned on.'
  return pc === 'on' ? 'Shutdown sent. Windows is closing your apps.' : 'Pressed. Waiting for your PC to start…'
}
