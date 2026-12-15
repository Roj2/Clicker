// The Android app opens these by key and keeps its own copy (Bridge.kt); scripts/links.test.mjs
// checks the two lists match.
export const LINKS = {
  author: 'https://rogie.tacder.dev',
  source: 'https://github.com/Roj2/clicker',
  license: 'https://github.com/Roj2/clicker/blob/master/LICENSE',
  issues: 'https://github.com/Roj2/clicker/issues',
} as const

export type LinkKey = keyof typeof LINKS
