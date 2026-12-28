/** The role list, read by the roles screen and by the staff screen's role picker. Roles are tenant-wide. */
import { useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'

import { apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'

import { allPages } from './allPages'
import { withQuery, type Paged } from './paging'

/** Backend `RoleResource`. The owner role holds `*`. */
export type Role = {
  id: string
  slug: string
  name: string
  permissions: string[]
  is_system: boolean
  users_count: number
}

export type RolePage = Paged<Role>

export const listRoles = (page: number, signal: AbortSignal, perPage = 100) =>
  apiJson<RolePage>(withQuery('/api/roles', { page, per_page: perPage }), { signal })

export const useAllRoles = () =>
  useQuery({
    queryKey: queryKeys.roles.list({ all: true }),
    queryFn: ({ signal }) => allPages((page) => listRoles(page, signal)),
  })

/** The starter roles' names as seeded (backend `Permissions::starterRoles()`), by slug. */
const SEEDED_NAMES: Record<string, string> = {
  owner: 'المدير',
  optometrist: 'أخصائي بصريات',
  cashier: 'كاشير',
  storekeeper: 'أمين مخزن',
  lab_technician: 'فني معمل',
}

type DefaultRole = 'owner' | 'optometrist' | 'cashier' | 'storekeeper' | 'lab_technician'

/**
 * A role's name to show: a starter role still under its seeded (Arabic) name in the UI language, any other name as
 * the shop stored it (a renamed starter role included).
 */
export function roleLabel(role: { slug?: string; name: string }, t: TFunction): string {
  const slug = role.slug
  return slug !== undefined && SEEDED_NAMES[slug] === role.name ? t(`roles.defaults.${slug as DefaultRole}`) : role.name
}
