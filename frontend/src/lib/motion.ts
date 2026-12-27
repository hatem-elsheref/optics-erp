import type { TargetAndTransition, Transition } from 'motion/react'

/**
 * The app's motion, in one place: soft and short (150–250 ms), ease-out, small distances, no springs that bounce.
 * Everything here is switched off for people who ask for less motion (`MotionConfig reducedMotion="user"` in
 * Providers); CSS keyframes in index.css follow the same numbers and the same media query.
 */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const
export const EASE_IN = [0.4, 0, 1, 1] as const

export const DURATION = { fast: 0.15, base: 0.2, slow: 0.25 } as const

export const soft: Transition = { duration: DURATION.base, ease: EASE_OUT }
export const quick: Transition = { duration: DURATION.fast, ease: EASE_OUT }

/** Layout changes (the sidebar folding, the tab line moving): the same curve, never a spring. */
export const layoutTransition: Transition = { type: 'tween', duration: DURATION.slow, ease: EASE_OUT }

/** A page coming in: a few pixels from the reading direction's end, fading in. `rtl` flips the side. */
export function pageEnter(rtl: boolean): { initial: TargetAndTransition; animate: TargetAndTransition } {
  return {
    initial: { opacity: 0, x: rtl ? -8 : 8 },
    animate: { opacity: 1, x: 0, transition: soft },
  }
}

/** How many rows animate in on a list's first load; the rest are there at once. */
export const STAGGERED_ROWS = 8

/** A row arriving on first load: a tiny rise, staggered by 25 ms for the first few. */
export function rowEnter(index: number): {
  initial: TargetAndTransition | false
  animate: TargetAndTransition
  transition: Transition
} {
  if (index >= STAGGERED_ROWS) return { initial: false, animate: { opacity: 1, y: 0 }, transition: { duration: 0 } }
  return {
    initial: { opacity: 0, y: 4 },
    animate: { opacity: 1, y: 0 },
    transition: { ...quick, delay: index * 0.025 },
  }
}

/** A block appearing (a KPI figure, a card): fade and 4 px rise. */
export const appear = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0 },
  transition: soft,
} as const
