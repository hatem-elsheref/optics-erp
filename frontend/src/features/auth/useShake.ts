import { useAnimate } from 'motion/react'
import { useCallback } from 'react'

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** A small sideways shake for a refused form (about 6 px, 350 ms). Nothing for people who ask for less motion. */
export function useShake<T extends HTMLElement>() {
  const [scope, animate] = useAnimate<T>()
  const shake = useCallback(() => {
    if (reduced() || !scope.current) return
    void animate(scope.current, { x: [0, -6, 6, -4, 4, 0] }, { duration: 0.35, ease: 'easeOut' })
  }, [animate, scope])
  return [scope, shake] as const
}
