import { useCallback, useSyncExternalStore } from 'react'

/** Whether a media query matches now, re-rendering when it changes. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', listener)
      return () => list.removeEventListener('change', listener)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}

/** The width from which the sidebar stays on screen (Tailwind `lg`). */
export const useDesktop = () => useMediaQuery('(min-width: 1024px)')
