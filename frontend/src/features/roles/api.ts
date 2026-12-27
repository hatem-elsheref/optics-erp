/** Roles are tenant-wide: no request here takes a `branchId`. */
import { apiJson } from '@/api/http'

/** Backend `RoleResource`. The owner role holds `*`. */
export type Role = {
  id: string
  slug: string
  name: string
  permissions: string[]
  is_system: boolean
  users_count: number
}

/** What create takes and update replaces. */
export type RoleInput = Pick<Role, 'name' | 'permissions'>

export type RolePage = { data: Role[]; meta: { next_cursor: string | null } }

/** `GET /api/permissions`: group name to the permissions in it. */
export type PermissionCatalogue = Record<string, string[]>

export const listRoles = (cursor: string | null, signal: AbortSignal) =>
  apiJson<RolePage>(cursor ? `/api/roles?${new URLSearchParams({ cursor })}` : '/api/roles', { signal })

export const listPermissions = (signal: AbortSignal) =>
  apiJson<{ data: PermissionCatalogue }>('/api/permissions', { signal })

/** Creates without an `id`, else replaces that role. */
export const saveRole = (input: RoleInput, id?: string) =>
  apiJson<{ data: Role }>(id ? `/api/roles/${id}` : '/api/roles', { method: id ? 'PUT' : 'POST', body: input })

export const deleteRole = (id: string) => apiJson<void>(`/api/roles/${id}`, { method: 'DELETE' })
