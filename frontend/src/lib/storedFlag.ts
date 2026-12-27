/** A yes/no choice of this browser (the folded sidebar), kept in localStorage and shared by every reader. */
import { useCallback, useSyncExternalStore } from 'react'

const listeners = new Map<string, Set<() => void>>()

function read(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function write(key: string, value: boolean) {
  try {
    if (value) localStorage.setItem(key, '1')
    else localStorage.removeItem(key)
  } catch {
    /* refused storage: lasts as long as the tab would have it */
  }
  listeners.get(key)?.forEach((listener) => listener())
}

export function useStoredFlag(key: string): [boolean, (value: boolean) => void] {
  const subscribe = useCallback(
    (listener: () => void) => {
      const set = listeners.get(key) ?? new Set()
      set.add(listener)
      listeners.set(key, set)
      return () => void set.delete(listener)
    },
    [key],
  )
  const value = useSyncExternalStore(subscribe, () => read(key))
  const setValue = useCallback((next: boolean) => write(key, next), [key])
  return [value, setValue]
}
