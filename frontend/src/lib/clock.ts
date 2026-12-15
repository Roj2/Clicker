import { useSyncExternalStore } from 'react'

export type HourCycle = 12 | 24

const KEY = 'clicker.clock'
const listeners = new Set<() => void>()

export function hourCycle(): HourCycle {
  return localStorage.getItem(KEY) === '24' ? 24 : 12
}

export function setHourCycle(cycle: HourCycle) {
  if (cycle === 24) localStorage.setItem(KEY, '24')
  else localStorage.removeItem(KEY)
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useHourCycle(): HourCycle {
  return useSyncExternalStore(subscribe, hourCycle)
}
