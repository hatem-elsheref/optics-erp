import { describe, expect, it } from 'vitest'

import { branchStore } from '@/lib/branchStore'

import { queryKeys } from './queryKeys'

describe('queryKeys', () => {
  it('roots every key at the tenant', () => {
    const keys = [
      queryKeys.all(),
      queryKeys.me(),
      queryKeys.permissions(),
      queryKeys.branches.list(),
      queryKeys.users.detail('1'),
      queryKeys.roles.all(),
      queryKeys.auditEvents.list({ event: 'x' }),
      queryKeys.inBranch('stock'),
    ]

    for (const key of keys) expect(key.slice(0, 2)).toEqual(['t', 'test.optics.test'])
  })

  it('keeps one branch apart from another', () => {
    branchStore.set('a')
    const first = queryKeys.inBranch('stock', 'list')
    branchStore.set('b')

    expect(first).toEqual(['t', 'test.optics.test', 'b', 'a', 'stock', 'list'])
    expect(queryKeys.inBranch('stock', 'list')).not.toEqual(first)
  })
})
