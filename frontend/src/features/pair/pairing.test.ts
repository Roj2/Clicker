import { describe, expect, it } from 'vitest'
import { defaultDeviceName, formatPairCode } from './pairing'

describe('formatPairCode', () => {
  it('uppercases, drops lookalikes and groups 4-4', () => {
    expect(formatPairCode('ab2c')).toBe('AB2C')
    expect(formatPairCode('ab2cd7ef')).toBe('AB2C-D7EF')
    expect(formatPairCode('ab2c-d7ef9')).toBe('AB2C-D7EF')
    expect(formatPairCode('O0I1L')).toBe('')
  })
})

describe('defaultDeviceName', () => {
  it('names common devices', () => {
    expect(defaultDeviceName('Mozilla/5.0 (Linux; Android 15; Pixel 8)')).toBe('Android phone')
    expect(defaultDeviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('Windows PC')
  })
})
