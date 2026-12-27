/** Roles are tenant-wide: no request here takes a `branchId`. */
import { apiJson } from '@/api/http'
import type { Role } from '@/lib/roles'

export type { Role }

/** What create takes and update replaces. */
export type RoleInput = Pick<Role, 'name' | 'permissions'>

/** `GET /api/permissions`: group name to the permissions in it. */
export type PermissionCatalogue = Record<string, string[]>

export const listPermissions = (signal: AbortSignal) =>
  apiJson<{ data: PermissionCatalogue }>('/api/permissions', { signal })

/** Creates without an `id`, else replaces that role. */
export const saveRole = (input: RoleInput, id?: string) =>
  apiJson<{ data: Role }>(id ? `/api/roles/${id}` : '/api/roles', { method: id ? 'PUT' : 'POST', body: input })

export const deleteRole = (id: string) => apiJson<void>(`/api/roles/${id}`, { method: 'DELETE' })
