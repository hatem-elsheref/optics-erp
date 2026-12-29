import { useCallback, useRef } from 'react'

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/**
 * A small sideways shake for a refused form (about 6 px, 350 ms). Nothing for people who ask for less motion. The
 * browser's own animation, so that signing in does not wait for the animation library.
 */
export function useShake<T extends HTMLElement>() {
  const scope = useRef<T>(null)
  const shake = useCallback(() => {
    if (reduced()) return
    scope.current?.animate?.(
      [0, -6, 6, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 350, easing: 'ease-out' },
    )
  }, [])
  return [scope, shake] as const
}
