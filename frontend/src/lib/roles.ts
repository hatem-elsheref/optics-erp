/** The role list, read by the roles screen and by the staff screen's role picker. Roles are tenant-wide. */
import { useQuery } from '@tanstack/react-query'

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
