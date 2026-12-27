/** The role list, read by the roles screen and by the staff screen's role picker. Roles are tenant-wide. */
import { useQuery } from '@tanstack/react-query'

import { apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'

import { allPages, pageQuery } from './allPages'

/** Backend `RoleResource`. The owner role holds `*`. */
export type Role = {
  id: string
  slug: string
  name: string
  permissions: string[]
  is_system: boolean
  users_count: number
}

export type RolePage = { data: Role[]; meta: { next_cursor: string | null } }

export const listRoles = (cursor: string | null, signal: AbortSignal, perPage?: number) =>
  apiJson<RolePage>(`/api/roles${pageQuery(cursor, perPage)}`, { signal })

export const useAllRoles = () =>
  useQuery({
    queryKey: queryKeys.roles.list({ all: true }),
    queryFn: ({ signal }) => allPages((cursor) => listRoles(cursor, signal, 100)),
  })
