import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'
import { useAllBranches } from '@/lib/branches'
import { useAllRoles } from '@/lib/roles'
import { useAuth } from '@/lib/session'
import { listAuditEvents } from '@/lib/audit'
import { patchPages } from '@/lib/patchPages'
import type { UserPage } from '@/lib/users'

import {
  getUser,
  listUserPage,
  resetPassword,
  saveUser,
  setUserActive,
  type User,
  type UserFilters,
  type UserInput,
} from './api'

/** The filters are part of the key, so changing one starts again from the first page. */
export const useUsers = (filters: UserFilters) =>
  useInfiniteQuery({
    // `paged`: the cache holds pages, so a plain list of users elsewhere must not share the key.
    queryKey: queryKeys.users.list({ paged: true, ...filters }),
    queryFn: ({ pageParam, signal }) => listUserPage(filters, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.meta.next_cursor,
    placeholderData: keepPreviousData,
  })

/** One person. A row already in a list shows at once while the full record is read. */
export function useUser(id: string) {
  const client = useQueryClient()
  return useQuery({
    queryKey: queryKeys.users.detail(id),
    queryFn: async ({ signal }) => (await getUser(id, signal)).data,
    placeholderData: () => {
      for (const [, data] of client.getQueriesData<InfiniteData<UserPage>>({ queryKey: queryKeys.users.all() })) {
        const found = data?.pages?.flatMap((page) => page.data).find((user) => user.id === id)
        if (found) return found
      }
      return undefined
    },
  })
}

/** What was done to this person, newest first (the trail filtered by subject). Needs `audit.view`. */
export const useUserActivity = (id: string, enabled: boolean) => {
  const filters = { subject_type: 'user', subject_id: id }
  return useInfiniteQuery({
    queryKey: queryKeys.auditEvents.list({ paged: true, ...filters }),
    queryFn: ({ pageParam, signal }) => listAuditEvents(filters, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.meta.next_cursor,
    enabled,
    refetchOnMount: 'always',
  })
}

export type BranchOption = User['branches'][number] & { is_active?: boolean }

/**
 * What the form picks from: every role, and the branches the actor may give (all of them with `branches.all`,
 * else their own). `current` are the branches the person has, kept on offer even when the actor's list, which holds
 * open branches only, leaves one out.
 */
export function useFormOptions(current: User['branches']) {
  const { me, can } = useAuth()
  const everywhere = can('branches.all')
  const roles = useAllRoles()
  const all = useAllBranches(everywhere)

  const offered: BranchOption[] = (everywhere ? all.data : me.branches) ?? []
  const branches = [...offered, ...current.filter((mine) => !offered.some((branch) => branch.id === mine.id))]
  const queries = everywhere ? [roles, all] : [roles]

  return {
    roles: roles.data ?? [],
    branches,
    ready: queries.every((query) => query.data !== undefined),
    loading: queries.some((query) => query.isPending),
    error: queries.find((query) => query.isError && !query.isFetching)?.error,
    retry: () => queries.filter((query) => query.isError).forEach((query) => void query.refetch()),
  }
}

/** After a write: change the cached row at once, then read the lists again. */
function useRefresh() {
  const client = useQueryClient()
  const { me } = useAuth()
  return (saved: User) => {
    patchPages<User>(client, queryKeys.users.all(), (users) =>
      users.map((user) => (user.id === saved.id ? saved : user)),
    )
    client.setQueryData<User>(queryKeys.users.detail(saved.id), (old) => old && saved)
    // Not awaited: the write is done, and the screen should not wait for every page to be read again.
    void client.invalidateQueries({ queryKey: queryKeys.users.all() })
    // Roles show how many have them.
    void client.invalidateQueries({ queryKey: queryKeys.roles.all() })
    // The person's history has a new line.
    void client.invalidateQueries({ queryKey: queryKeys.auditEvents.all() })
    // Oneself: what this person may do, and where, has changed with it.
    if (saved.id === me.id) void client.invalidateQueries({ queryKey: queryKeys.auth.me() })
  }
}

/** The form shows the failure itself. */
export function useSaveUser(id: string | undefined, onError: (error: Error) => void) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (input: UserInput) => saveUser(input, id),
    meta: { done: 'common.saved', handlesError: true },
    onSuccess: ({ data }) => refresh(data),
    onError,
  })
}

export function useSetUserActive() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => setUserActive(id, active),
    meta: { done: 'common.saved' },
    onSuccess: ({ data }) => refresh(data),
  })
}

/** The dialog shows the failure itself. */
export function useResetPassword(id: string, onError: (error: Error) => void) {
  return useMutation({
    mutationFn: (password: string) => resetPassword(id, password),
    meta: { done: 'users.passwordReset', handlesError: true },
    onError,
  })
}
