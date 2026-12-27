import { describe, expect, it } from 'vitest'

import { queryKeys } from './queryKeys'

describe('queryKeys', () => {
  it('roots every key at the tenant', () => {
    const keys = [
      queryKeys.all(),
      queryKeys.auth.me(),
      queryKeys.permissions(),
      queryKeys.branches.list(),
      queryKeys.users.detail('1'),
      queryKeys.roles.all(),
      queryKeys.auditEvents.list({ event: 'x' }),
      queryKeys.branchDomain('stock').all('a'),
    ]

    for (const key of keys) expect(key.slice(0, 2)).toEqual(['t', 'test.optics.test'])
  })

  it('keeps one branch apart from another', () => {
    const stock = queryKeys.branchDomain('stock')
    const root = ['t', 'test.optics.test', 'b', 'a', 'stock']

    expect(stock.all('a')).toEqual(root)
    expect(stock.list('a', { q: 'x' })).toEqual([...root, 'list', { q: 'x' }])
    expect(stock.detail('a', '1')).toEqual([...root, 'detail', '1'])
    expect(stock.list('b', { q: 'x' })).not.toEqual(stock.list('a', { q: 'x' }))
  })
})
