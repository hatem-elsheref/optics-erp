import { BriefcaseBusinessIcon, ShoppingBagIcon, WarehouseIcon, type LucideIcon } from 'lucide-react'

import type { screens } from './screens'

export type ScreenKey = keyof typeof screens

export type NavGroup = {
  key: string
  label: 'nav.groups.inventory' | 'nav.groups.purchases' | 'nav.groups.management'
  icon: LucideIcon
  screens: readonly ScreenKey[]
}

/**
 * The sidebar's order: a screen alone, or a group of screens. Adding a group is one entry here (the sidebar and the
 * "more" sheet read it; bottom bar, palette and breadcrumb keep reading `screens`). Profile is in the user menu.
 */
export const navMenu: readonly (ScreenKey | NavGroup)[] = [
  'home',
  'customers',
  { key: 'inventory', label: 'nav.groups.inventory', icon: WarehouseIcon, screens: ['products', 'stock', 'transfers'] },
  { key: 'purchases', label: 'nav.groups.purchases', icon: ShoppingBagIcon, screens: ['suppliers', 'purchases'] },
  {
    key: 'management',
    label: 'nav.groups.management',
    icon: BriefcaseBusinessIcon,
    screens: ['branches', 'users', 'roles', 'audit'],
  },
]

/** Pinned at the foot of the menu, outside the groups. */
export const navFoot: readonly ScreenKey[] = ['settings']
