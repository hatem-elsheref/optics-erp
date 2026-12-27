/** The staff list, read by the staff screen and by the activity log's "who" filter. Tenant-wide. */
import { useQuery } from '@tanstack/react-query'

import { apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'

import { allPages } from './allPages'
import { withQuery, type Paged } from './paging'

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
  /** They asked for a new password and no manager has answered yet. */
  pending_password_request?: { created_at: string } | null
  /** They still sign in with a temporary password. */
  must_change_password?: boolean
}

export type UserPage = Paged<User>

export const listUsers = (page: number, signal: AbortSignal, perPage = 100) =>
  apiJson<UserPage>(withQuery('/api/users', { page, per_page: perPage }), { signal })

/** Takes `users.manage`; without `branches.all`, only the staff of one's own branches. */
export const useAllUsers = (enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.users.list({ all: true }),
    queryFn: ({ signal }) => allPages((page) => listUsers(page, signal)),
    enabled,
  })
