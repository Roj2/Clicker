const INVALID = { error: 'That doesn’t look like a web address.' }

export function parseAddress(text) {
  const typed = text.trim()
  let url
  try {
    url = new URL(typed.includes('://') ? typed : `https://${typed}`)
  } catch {
    return INVALID
  }
  if (url.protocol === 'http:') return { error: 'Use an https:// address.' }
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.')) return INVALID
  return { origin: url.origin }
}
