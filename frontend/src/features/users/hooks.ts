import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'
import i18n from '@/i18n'
import { useAllBranches } from '@/lib/branches'
import { useAllRoles } from '@/lib/roles'
import { useAuth } from '@/lib/session'
import { listAuditEvents } from '@/lib/audit'
import { switchActiveAhead, toastSwitch, type ActiveSwitch } from '@/lib/optimistic'
import { findInPages, patchPages } from '@/lib/patchPages'

import {
  dismissPasswordRequest,
  getUser,
  listPasswordRequests,
  listUserPage,
  resetPassword,
  saveUser,
  setUserActive,
  type User,
  type UserQuery,
  type UserInput,
} from './api'

/** One page of staff; the filters and the page are part of the key. The last page stays while the next is read. */
export const useUsers = (query: UserQuery) =>
  useQuery({
    queryKey: queryKeys.users.list({ paged: true, ...query }),
    queryFn: ({ signal }) => listUserPage(query, signal),
    placeholderData: keepPreviousData,
  })

/** One person. A row already in a list shows at once while the full record is read. */
export function useUser(id: string) {
  const client = useQueryClient()
  return useQuery({
    queryKey: queryKeys.users.detail(id),
    queryFn: async ({ signal }) => (await getUser(id, signal)).data,
    placeholderData: () => findInPages<User>(client, queryKeys.users.all(), (user) => user.id === id),
  })
}

/** What was done to this person, newest first (the trail filtered by subject). Needs `audit.view`. */
export const useUserActivity = (id: string, page: number, enabled: boolean) => {
  const query = { subject_type: 'user', subject_id: id, page: String(page), per_page: '10' }
  return useQuery({
    queryKey: queryKeys.auditEvents.list({ paged: true, ...query }),
    queryFn: ({ signal }) => listAuditEvents(query, signal),
    enabled,
    refetchOnMount: 'always',
    placeholderData: keepPreviousData,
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

/** On and off show at once (rolled back if refused); switching off offers Undo in its toast. */
export function useSetUserActive() {
  const refresh = useRefresh()
  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: ({ id, active }: ActiveSwitch) => setUserActive(id, active),
    onMutate: (change) => switchActiveAhead(client, queryKeys.users.all(), change),
    onError: (_error, _change, restore) => restore?.(),
    onSuccess: ({ data }, change) => {
      refresh(data)
      toastSwitch(change, mutation.mutate, i18n.t('users.deactivated', { name: change.name }))
    },
  })
  return mutation
}

/** After a password request is answered or dismissed: the list, the badges on staff, the home screen's count. */
function useRequestsChanged() {
  const client = useQueryClient()
  return () => {
    void client.invalidateQueries({ queryKey: queryKeys.passwordRequests.all() })
    void client.invalidateQueries({ queryKey: queryKeys.users.all() })
    void client.invalidateQueries({ queryKey: queryKeys.dashboard() })
  }
}

/** The dialog shows the failure itself. A new password also answers the person's pending request. */
export function useResetPassword(id: string, onError: (error: Error) => void) {
  const changed = useRequestsChanged()
  return useMutation({
    mutationFn: (password: string) => resetPassword(id, password),
    meta: { done: 'users.passwordReset', handlesError: true },
    onSuccess: changed,
    onError,
  })
}

/** Pending forgotten-password requests, one page. `per_page` 10 is enough for the count on the tab. */
export const usePasswordRequests = (query: { page?: string; per_page?: string }) =>
  useQuery({
    queryKey: queryKeys.passwordRequests.list({ paged: true, ...query }),
    queryFn: ({ signal }) => listPasswordRequests(query, signal),
    placeholderData: keepPreviousData,
  })

/** The pending request of one person, looked up in the first hundred (the list is short by nature). */
export function usePendingRequestOf(userId: string, enabled: boolean) {
  const query = { page: '1', per_page: '100' }
  const list = useQuery({
    queryKey: queryKeys.passwordRequests.list({ paged: true, ...query }),
    queryFn: ({ signal }) => listPasswordRequests(query, signal),
    enabled,
  })
  return list.data?.data.find((request) => request.user.id === userId)
}

export function useDismissPasswordRequest() {
  const changed = useRequestsChanged()
  return useMutation({
    mutationFn: (id: string) => dismissPasswordRequest(id),
    meta: { done: 'users.dismissed' },
    onSettled: changed,
  })
}
