import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'
import i18n from '@/i18n'
import { switchActiveAhead, toastSwitch, type ActiveSwitch } from '@/lib/optimistic'

import { listBranchPage, saveBranch, setBranchActive, type BranchQuery, type BranchInput } from './api'

/** One page of branches; the filters and the page are part of the key. */
export const useBranches = (query: BranchQuery) =>
  useQuery({
    queryKey: queryKeys.branches.list({ paged: true, ...query }),
    queryFn: ({ signal }) => listBranchPage(query, signal),
    // The rows stay while a new search is read, so the table does not blink on every key.
    placeholderData: keepPreviousData,
  })

/**
 * After a write: the list, the staff list, which shows branch names, and the person, whose own branches (and
 * switcher) may have changed with it.
 */
function useRefresh() {
  const client = useQueryClient()
  // Not awaited: the write is done, and the screen should not wait for every page to be read again.
  return () => {
    void client.invalidateQueries({ queryKey: queryKeys.branches.all() })
    void client.invalidateQueries({ queryKey: queryKeys.users.all() })
    void client.invalidateQueries({ queryKey: queryKeys.auth.me() })
  }
}

/** The form shows the failure itself. */
export function useSaveBranch(id: string | undefined, onError: (error: Error) => void) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (input: BranchInput) => saveBranch(input, id),
    meta: { done: 'common.saved', handlesError: true },
    onSuccess: refresh,
    onError,
  })
}

/** On and off show at once (rolled back if refused); closing a branch offers Undo in its toast. */
export function useSetBranchActive() {
  const refresh = useRefresh()
  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: ({ id, active }: ActiveSwitch) => setBranchActive(id, active),
    onMutate: (change) => switchActiveAhead(client, queryKeys.branches.all(), change),
    onError: (_error, _change, restore) => restore?.(),
    onSuccess: (_data, change) => {
      refresh()
      toastSwitch(change, mutation.mutate, i18n.t('branches.deactivated', { name: change.name }))
    },
  })
  return mutation
}
