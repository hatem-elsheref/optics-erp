/** Staff are tenant-wide: no request here takes a `branchId`. */
import { apiJson } from '@/api/http'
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

const withQuery = (path: string, params: Record<string, string | undefined>) => {
  const query = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => !!entry[1]))
  const text = query.toString()
  return text ? `${path}?${text}` : path
}

export const listUserPage = (filters: UserFilters, cursor: string | null, signal: AbortSignal) =>
  apiJson<UserPage>(withQuery('/api/users', { ...filters, cursor: cursor ?? undefined }), { signal })

export const getUser = (id: string, signal: AbortSignal) =>
  apiJson<{ data: User }>(`/api/users/${encodeURIComponent(id)}`, { signal })

/** Creates without an `id`, else replaces that user. */
export const saveUser = (input: UserInput, id?: string) =>
  apiJson<{ data: User }>(id ? `/api/users/${id}` : '/api/users', { method: id ? 'PUT' : 'POST', body: input })

export const setUserActive = (id: string, active: boolean) =>
  apiJson<{ data: User }>(`/api/users/${id}/${active ? 'activate' : 'deactivate'}`, { method: 'POST' })

export const resetPassword = (id: string, password: string) =>
  apiJson<void>(`/api/users/${id}/password`, { method: 'PUT', body: { password } })
