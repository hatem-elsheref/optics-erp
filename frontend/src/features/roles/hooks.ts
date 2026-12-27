import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'
import { patchPages } from '@/lib/patchPages'
import type { Role } from '@/lib/roles'
import { useAuth } from '@/lib/session'

import { deleteRole, listPermissions, listRolePage, saveRole, type RoleInput } from './api'

/** The search is part of the key, so changing it starts again from the first page. */
export const useRoles = (filters: { q?: string }) =>
  useInfiniteQuery({
    // `paged`: the cache holds pages, so a plain list of roles elsewhere must not share the key.
    queryKey: queryKeys.roles.list({ paged: true, ...filters }),
    queryFn: ({ pageParam, signal }) => listRolePage(filters, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.meta.next_cursor,
    placeholderData: keepPreviousData,
  })

export const usePermissionCatalogue = () =>
  useQuery({
    queryKey: queryKeys.permissions(),
    queryFn: async ({ signal }) => (await listPermissions(signal)).data,
  })

/** After a write: change the cached rows at once, then read the roles again. */
function useRefresh() {
  const client = useQueryClient()
  return (change: (roles: Role[]) => Role[]) => {
    patchPages(client, queryKeys.roles.all(), change)
    // Not awaited: the write is done, and the screen should not wait for every page to be read again.
    void client.invalidateQueries({ queryKey: queryKeys.roles.all() })
    // The staff list shows role names.
    void client.invalidateQueries({ queryKey: queryKeys.users.all() })
  }
}

/** The form shows the failure itself. */
export function useSaveRole(id: string | undefined, onError: (error: Error) => void) {
  const refresh = useRefresh()
  const client = useQueryClient()
  const { me } = useAuth()
  return useMutation({
    mutationFn: (input: RoleInput) => saveRole(input, id),
    meta: { done: 'common.saved', handlesError: true },
    onSuccess: ({ data: saved }) => {
      client.setQueryData<{ data: Role }>(queryKeys.roles.detail(saved.id), (old) => old && { data: saved })
      refresh((roles) => roles.map((role) => (role.id === saved.id ? saved : role)))
      // One's own role: what this person may do has changed with it.
      if (saved.id === me.role.id) void client.invalidateQueries({ queryKey: queryKeys.auth.me() })
    },
    onError,
  })
}

/** The confirm dialog shows the failure itself. */
export function useDeleteRole() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) => deleteRole(id),
    meta: { done: 'common.deleted', handlesError: true },
    onSuccess: (_data, id) => refresh((roles) => roles.filter((role) => role.id !== id)),
  })
}
