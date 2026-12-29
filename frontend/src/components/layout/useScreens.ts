import { useLocation } from 'react-router'

import { canAny, useAuth } from '@/lib/session'

import { screens } from './screens'

export type Screen = (typeof screens)[keyof typeof screens]

/** The screens this person may open, in menu order. */
export function useScreens(): Screen[] {
  const { can } = useAuth()
  return Object.values(screens).filter((screen) => screen.permission === null || canAny(can, screen.permission))
}

/** The screen a path belongs to: the longest matching path, so `/` is home only. */
export const screenOf = (pathname: string): Screen | undefined =>
  Object.values(screens)
    .filter(({ path }) => (path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`)))
    .sort((a, b) => b.path.length - a.path.length)[0]

/**
 * A menu link's `end` (exact match only): the home, and any screen the current path does not belong to. A screen inside
 * another (`/stock/transfers` in `/stock`) lights itself, not the outer one too.
 */
export function useNavEnd(): (path: string) => boolean {
  const current = screenOf(useLocation().pathname)?.path
  return (path) => path === '/' || current !== path
}

/** What a phone shows in the bar: home, then the busiest screens this person can open. The rest is in "more". */
const ORDER: string[] = [
  screens.home.path,
  screens.customers.path,
  screens.products.path,
  screens.users.path,
  screens.branches.path,
  screens.audit.path,
  screens.roles.path,
]
const SLOTS = 4

export function usePrimaryScreens(): { primary: Screen[]; rest: Screen[] } {
  const screens = useScreens()
  const ranked = [...screens].sort((a, b) => rank(a) - rank(b))
  const primary = ranked.slice(0, SLOTS).filter((screen) => ORDER.includes(screen.path))
  return { primary, rest: screens.filter((screen) => !primary.includes(screen)) }
}

const rank = (screen: Screen) => {
  const at = ORDER.indexOf(screen.path)
  return at === -1 ? ORDER.length : at
}
