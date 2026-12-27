/** Roles are tenant-wide: no request here takes a `branchId`. */
import { apiJson } from '@/api/http'
import type { Role, RolePage } from '@/lib/roles'

export type { Role }

/** What create takes and update replaces. */
export type RoleInput = Pick<Role, 'name' | 'permissions'>

/** `GET /api/permissions`: group name to the permissions in it. */
export type PermissionCatalogue = Record<string, string[]>

/** `GET /api/roles` takes a search only. */
export const ROLE_FILTERS = ['q'] as const

export const listRolePage = (filters: { q?: string }, cursor: string | null, signal: AbortSignal) => {
  const query = new URLSearchParams(filters as Record<string, string>)
  if (cursor) query.set('cursor', cursor)
  const text = query.toString()
  return apiJson<RolePage>(`/api/roles${text ? `?${text}` : ''}`, { signal })
}

export const listPermissions = (signal: AbortSignal) =>
  apiJson<{ data: PermissionCatalogue }>('/api/permissions', { signal })

/** Creates without an `id`, else replaces that role. */
export const saveRole = (input: RoleInput, id?: string) =>
  apiJson<{ data: Role }>(id ? `/api/roles/${id}` : '/api/roles', { method: id ? 'PUT' : 'POST', body: input })

export const deleteRole = (id: string) => apiJson<void>(`/api/roles/${id}`, { method: 'DELETE' })
