/** Staff are tenant-wide: no request here takes a `branchId`. */
import { apiJson } from '@/api/http'
import type { User } from '@/lib/users'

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

/** Creates without an `id`, else replaces that user. */
export const saveUser = (input: UserInput, id?: string) =>
  apiJson<{ data: User }>(id ? `/api/users/${id}` : '/api/users', { method: id ? 'PUT' : 'POST', body: input })

export const setUserActive = (id: string, active: boolean) =>
  apiJson<{ data: User }>(`/api/users/${id}/${active ? 'activate' : 'deactivate'}`, { method: 'POST' })

export const resetPassword = (id: string, password: string) =>
  apiJson<void>(`/api/users/${id}/password`, { method: 'PUT', body: { password } })
