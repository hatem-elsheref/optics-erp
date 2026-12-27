import { describe, expect, it } from 'vitest'

import { shopHost } from './shopHost'

describe('shop address on the sign-in page', () => {
  it.each([
    ['demo.optics.test', undefined, 'demo.optics.test'],
    ['nour.example.com:8443', undefined, 'nour.example.com'],
    ['localhost:5174', 'http://demo.optics.test', 'demo.optics.test'],
    ['localhost:5174', undefined, null],
    ['127.0.0.1', undefined, null],
    ['example.com', undefined, null],
    ['localhost', 'not a url', null],
  ])('%s (dev %s) → %s', (host, dev, expected) => {
    expect(shopHost(host, dev)).toBe(expected)
  })
})
