/** The staff list, read by the staff screen and by the activity log's "who" filter. Tenant-wide. */
import { useQuery } from '@tanstack/react-query'

import { apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'

import { allPages, pageQuery } from './allPages'

/** Backend `UserResource`. The phone is E.164. */
export type User = {
  id: string
  name: string
  phone: string | null
  username: string | null
  role: { id: string; slug: string; name: string }
  branches: { id: string; code: string; name: string }[]
  permissions_grant: string[]
  permissions_deny: string[]
  is_active: boolean
  last_login_at: string | null
  /** ISO 8601. */
  created_at?: string
}

export type UserPage = { data: User[]; meta: { next_cursor: string | null } }

export const listUsers = (cursor: string | null, signal: AbortSignal, perPage?: number) =>
  apiJson<UserPage>(`/api/users${pageQuery(cursor, perPage)}`, { signal })

/** Takes `users.manage`; without `branches.all`, only the staff of one's own branches. */
export const useAllUsers = (enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.users.list({ all: true }),
    queryFn: ({ signal }) => allPages((cursor) => listUsers(cursor, signal, 100)),
    enabled,
  })
