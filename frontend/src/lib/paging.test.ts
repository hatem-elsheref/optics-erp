import { describe, expect, it } from 'vitest'

import { pageSlots, withQuery } from './paging'

describe('pageSlots', () => {
  it('shows every page when there are few', () => {
    expect(pageSlots(1, 1)).toEqual([1])
    expect(pageSlots(2, 5)).toEqual([1, 2, 3, 4, 5])
  })

  it('keeps the first, the last and the neighbours, with gaps between', () => {
    expect(pageSlots(5, 16)).toEqual([1, 'gap', 4, 5, 6, 'gap', 16])
    expect(pageSlots(1, 16)).toEqual([1, 2, 'gap', 16])
    expect(pageSlots(16, 16)).toEqual([1, 'gap', 15, 16])
  })

  it('never hides a single page behind a gap', () => {
    expect(pageSlots(4, 16)).toEqual([1, 2, 3, 4, 5, 'gap', 16])
    expect(pageSlots(13, 16)).toEqual([1, 'gap', 12, 13, 14, 15, 16])
  })
})

describe('withQuery', () => {
  it('leaves out empty values', () => {
    expect(withQuery('/api/users', { q: '', page: 2, per_page: 15, role_id: undefined })).toBe(
      '/api/users?page=2&per_page=15',
    )
    expect(withQuery('/api/users', {})).toBe('/api/users')
  })
})
