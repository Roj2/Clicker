import { callNative, isNative } from './native'

const KEY = 'clicker.token'

// The app's secure storage answers later, but requests need the token right away, so it is read
// once before the first render and kept here.
let nativeToken: string | null = null

const save = (type: string, value?: string) => {
  callNative(type, value).catch((e) => console.error(e))
}

export async function loadToken(): Promise<void> {
  if (isNative()) nativeToken = await callNative('getToken').catch(() => null)
}

export function getToken(): string | null {
  return isNative() ? nativeToken : localStorage.getItem(KEY)
}

export function setToken(token: string): void {
  if (!isNative()) return localStorage.setItem(KEY, token)
  nativeToken = token
  save('setToken', token)
}

export function clearToken(): void {
  if (!isNative()) return localStorage.removeItem(KEY)
  nativeToken = null
  save('clearToken')
}
