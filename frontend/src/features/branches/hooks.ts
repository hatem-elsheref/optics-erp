import { keepPreviousData, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'

import { listBranchPage, saveBranch, setBranchActive, type BranchFilters, type BranchInput } from './api'

/** The filters are part of the key, so changing one starts again from the first page. */
export const useBranches = (filters: Partial<BranchFilters>) =>
  useInfiniteQuery({
    // `paged`: the cache holds pages, so a plain list of branches elsewhere must not share the key.
    queryKey: queryKeys.branches.list({ paged: true, ...filters }),
    queryFn: ({ pageParam, signal }) => listBranchPage(filters, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.meta.next_cursor,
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

export function useSetBranchActive() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => setBranchActive(id, active),
    meta: { done: 'common.saved' },
    onSuccess: refresh,
  })
}
