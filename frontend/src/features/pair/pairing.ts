const ALPHABET = /[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g

export function formatPairCode(raw: string): string {
  const clean = raw.toUpperCase().replace(ALPHABET, '').slice(0, 8)
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean
}

export function defaultDeviceName(userAgent: string): string {
  if (/android/i.test(userAgent)) return 'Android phone'
  if (/iphone|ipad/i.test(userAgent)) return 'iPhone'
  if (/windows/i.test(userAgent)) return 'Windows PC'
  if (/mac os/i.test(userAgent)) return 'Mac'
  return 'Browser'
}
