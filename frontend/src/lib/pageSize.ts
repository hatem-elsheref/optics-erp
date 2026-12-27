import { useCallback, useSyncExternalStore } from 'react'

import { DEFAULT_PAGE_SIZE, isPageSize } from './paging'

/** How many rows a list shows on one page: one choice for every list, kept in this browser. */
const KEY = 'optics.pageSize'
const listeners = new Set<() => void>()

export function readPageSize(): number {
  try {
    const saved = Number(localStorage.getItem(KEY))
    return isPageSize(saved) ? saved : DEFAULT_PAGE_SIZE
  } catch {
    return DEFAULT_PAGE_SIZE
  }
}

export function usePageSize(): [number, (size: number) => void] {
  const size = useSyncExternalStore(
    (notify) => {
      listeners.add(notify)
      return () => void listeners.delete(notify)
    },
    readPageSize,
    () => DEFAULT_PAGE_SIZE,
  )
  const set = useCallback((next: number) => {
    if (!isPageSize(next)) return
    try {
      localStorage.setItem(KEY, String(next))
    } catch {
      // Not kept; the page still changes for now.
    }
    listeners.forEach((notify) => notify())
  }, [])
  return [size, set]
}
