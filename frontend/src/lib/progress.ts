import { useEffect, useSyncExternalStore } from 'react'

/** Work the top bar shows that React Query does not know about (a screen's chunk loading). */
let pending = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())

export const progress = {
  start() {
    pending += 1
    emit()
    return () => {
      pending = Math.max(0, pending - 1)
      emit()
    }
  },
}

export const usePendingWork = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => pending,
  )

/** Rendered inside a Suspense fallback: the bar runs while the screen loads. */
export function useProgressWhileMounted() {
  useEffect(() => progress.start(), [])
}
