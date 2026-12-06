interface NativeApp {
  postMessage: (text: string) => void
  onmessage: ((event: { data: string }) => void) | null
}

declare global {
  interface Window {
    // Only the Android app adds this, and only for the address saved in it.
    clickerApp?: NativeApp
  }
}

interface Waiting {
  type: string
  resolve: (value: string | null) => void
  reject: (error: Error) => void
}

const waiting = new Map<number, Waiting>()
let lastId = 0

function onAnswer(event: { data: string }) {
  const { id, ok, value } = JSON.parse(event.data) as { id: number; ok: boolean; value?: string | null }
  const call = waiting.get(id)
  if (!call) return
  waiting.delete(id)
  if (ok) call.resolve(value ?? null)
  else call.reject(new Error(`The app could not do ${call.type}`))
}

export function isNative(): boolean {
  return window.clickerApp !== undefined
}

export function callNative(type: string, value?: string): Promise<string | null> {
  const app = window.clickerApp
  if (!app) return Promise.reject(new Error('Not running in the Android app'))
  app.onmessage = onAnswer
  return new Promise((resolve, reject) => {
    const id = ++lastId
    waiting.set(id, { type, resolve, reject })
    app.postMessage(JSON.stringify({ id, type, value }))
  })
}
