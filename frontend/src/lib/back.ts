declare global {
  interface Window {
    // The Android app calls this on the back gesture and closes itself when the answer is false.
    __clickerBack?: () => boolean
  }
}

const handlers: (() => boolean)[] = []

export function onBack(handler: () => boolean): () => void {
  handlers.push(handler)
  return () => {
    handlers.splice(handlers.lastIndexOf(handler), 1)
  }
}

window.__clickerBack = () => [...handlers].reverse().some((handler) => handler())
