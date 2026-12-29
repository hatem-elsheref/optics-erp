import { useLocation } from 'react-router'

import { navFoot, navMenu, type NavGroup } from './navGroups'
import { screens } from './screens'
import { screenOf, useScreens, type Screen } from './useScreens'

export type ResolvedGroup = Omit<NavGroup, 'screens'> & { screens: Screen[]; current: boolean }
export type NavEntry = { kind: 'link'; screen: Screen } | ({ kind: 'group' } & ResolvedGroup)

/**
 * The menu for this person: only screens they may open; a group with none is left out, a group with one shows it as a
 * plain link. A group is `current` when it holds the page being shown.
 */
export function useNavMenu(): { entries: NavEntry[]; foot: Screen[] } {
  const allowed = new Set(useScreens())
  const here = screenOf(useLocation().pathname)
  const pick = (keys: readonly (keyof typeof screens)[]) =>
    keys.map((key) => screens[key]).filter((s) => allowed.has(s))

  const entries = navMenu.flatMap((item): NavEntry[] => {
    if (typeof item === 'string') return pick([item]).map((screen) => ({ kind: 'link', screen }))
    const inside = pick(item.screens)
    if (inside.length < 2) return inside.map((screen) => ({ kind: 'link', screen }))
    return [{ kind: 'group', ...item, screens: inside, current: here !== undefined && inside.includes(here) }]
  })
  return { entries, foot: pick(navFoot) }
}

export type NavSection = { group?: NavGroup; screens: Screen[] }

/**
 * A list of screens ("more" on a phone) laid out as the menu is: first those on their own, then each group that keeps
 * at least two of them, under its title.
 */
export function sectionsOf(list: Screen[]): NavSection[] {
  const groups = navMenu
    .filter((item): item is NavGroup => typeof item !== 'string')
    .map((group) => ({ group, screens: list.filter((s) => group.screens.some((key) => screens[key] === s)) }))
    .filter((section) => section.screens.length > 1)
  const grouped = new Set(groups.flatMap((section) => section.screens))
  const alone = list.filter((s) => !grouped.has(s))
  return [...(alone.length > 0 ? [{ screens: alone }] : []), ...groups]
}
