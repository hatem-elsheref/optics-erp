import { describe, expect, it, vi } from 'vitest'

import { branchStore } from './branchStore'

describe('branchStore', () => {
  it('remembers the choice per user', () => {
    branchStore.load('u1', ['a', 'b'])
    expect(branchStore.get()).toBe('a')

    branchStore.set('b')
    expect(localStorage.getItem('optics.branch.u1')).toBe('b')

    branchStore.load('u2', ['a', 'b'])
    expect(branchStore.get()).toBe('a')
    branchStore.load('u1', ['a', 'b'])
    expect(branchStore.get()).toBe('b')
  })

  it('drops a remembered branch that is no longer allowed', () => {
    localStorage.setItem('optics.branch.u1', 'gone')

    branchStore.load('u1', ['a'])
    expect(branchStore.get()).toBe('a')

    branchStore.load('u1', [])
    expect(branchStore.get()).toBeNull()
  })

  it('tells subscribers about changes only', () => {
    const listener = vi.fn()
    const off = branchStore.subscribe(listener)

    branchStore.set('a')
    branchStore.set('a')
    branchStore.clear()
    off()
    branchStore.set('b')

    expect(listener).toHaveBeenCalledTimes(2)
  })
})
