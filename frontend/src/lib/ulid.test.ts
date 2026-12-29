import { describe, expect, it } from 'vitest'

import { ulid } from './ulid'

describe('ulid', () => {
  it('makes 26 Crockford letters, time first, a new one each call', () => {
    const a = ulid(1_798_675_200_000)
    expect(a).toMatch(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/)
    expect(a.slice(0, 10)).toBe(ulid(1_798_675_200_000).slice(0, 10))
    expect(ulid()).not.toBe(ulid())
  })

  it('sorts by time', () => {
    expect(ulid(1_000).slice(0, 10) < ulid(2_000).slice(0, 10)).toBe(true)
  })
})
