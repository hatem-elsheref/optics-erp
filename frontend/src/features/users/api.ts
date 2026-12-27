/** Staff are tenant-wide: no request here takes a `branchId`. */
import { apiJson } from '@/api/http'
import { withQuery } from '@/lib/paging'
import type { Paged } from '@/lib/paging'
import type { User, UserPage } from '@/lib/users'

export type { User }

/** What create takes (with `password`) and update replaces. The three lists are always sent. */
export type UserInput = {
  name: string
  phone: string | null
  username: string | null
  password?: string
  role_id: string
  branch_ids: string[]
  permissions_grant: string[]
  permissions_deny: string[]
}

/** `GET /api/users` (and the export) filters. Empty means not set. */
export const USER_FILTERS = ['q', 'role_id', 'branch_id', 'status', 'sort'] as const
export type UserFilters = Partial<Record<(typeof USER_FILTERS)[number], string>>
/** The API's order when none is asked for. */
export const USER_SORT = 'name'

/** A list request: the filters plus `page` and `per_page`. */
export type UserQuery = UserFilters & { page?: string; per_page?: string }

export const listUserPage = (query: UserQuery, signal: AbortSignal) =>
  apiJson<UserPage>(withQuery('/api/users', query), { signal })

export const getUser = (id: string, signal: AbortSignal) =>
  apiJson<{ data: User }>(`/api/users/${encodeURIComponent(id)}`, { signal })

/** Creates without an `id`, else replaces that user. */
export const saveUser = (input: UserInput, id?: string) =>
  apiJson<{ data: User }>(id ? `/api/users/${id}` : '/api/users', { method: id ? 'PUT' : 'POST', body: input })

export const setUserActive = (id: string, active: boolean) =>
  apiJson<{ data: User }>(`/api/users/${id}/${active ? 'activate' : 'deactivate'}`, { method: 'POST' })

export const resetPassword = (id: string, password: string) =>
  apiJson<void>(`/api/users/${id}/password`, { method: 'PUT', body: { password } })

/** `GET /api/password-requests`: pending, newest first, only those the viewer could resolve. */
export type PasswordRequest = {
  id: string
  status: 'pending'
  created_at: string
  requested_ip: string | null
  user_agent: string | null
  user: Pick<User, 'id' | 'name' | 'phone' | 'username' | 'role' | 'branches'>
}

export const listPasswordRequests = (query: { page?: string; per_page?: string }, signal: AbortSignal) =>
  apiJson<Paged<PasswordRequest>>(withQuery('/api/password-requests', query), { signal })

/** Closes a request without a new password (204). 422 `not_pending` when it was already handled. */
export const dismissPasswordRequest = (id: string) =>
  apiJson<void>(`/api/password-requests/${encodeURIComponent(id)}/dismiss`, { method: 'POST' })
