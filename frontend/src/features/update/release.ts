const VERSION = /^v?(\d+)\.(\d+)\.(\d+)$/

const parts = (v: string) => VERSION.exec(v)?.slice(1).map(Number) ?? null

export function isNewer(candidate: string, current: string): boolean {
  const [a, b] = [parts(candidate), parts(current)]
  if (!a || !b) return false
  const i = a.findIndex((n, k) => n !== b[k])
  return i >= 0 && a[i] > b[i]
}

/** GitHub's hourly limit for this internet connection is used up until retryAt (ms). */
export class BusyError extends Error {
  retryAt: number
  constructor(retryAt: number) {
    super('GitHub is busy')
    this.retryAt = retryAt
  }
}

export interface UpdateInfo {
  current: string
  available: string | null
}

/** Reads the app's checkUpdate answer. A release is published before CI attaches its APK. */
export function readCheck(answer: string | null): UpdateInfo {
  const found = JSON.parse(answer ?? 'null') as { current?: string; latest?: string; apk?: boolean; error?: string; retryAt?: number } | null
  if (found?.error === 'busy' && typeof found.retryAt === 'number') throw new BusyError(found.retryAt * 1000)
  if (!found?.current || found.error || !found.latest) throw new Error(found?.error ?? 'No answer from GitHub')
  const offer = found.apk === true && isNewer(found.latest, found.current)
  return { current: found.current, available: offer ? found.latest.replace(/^v/, '') : null }
}
