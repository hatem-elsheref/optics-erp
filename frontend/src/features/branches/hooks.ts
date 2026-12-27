import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'

import { listBranches, saveBranch, setBranchActive, type BranchInput } from './api'

export const useBranches = () =>
  useInfiniteQuery({
    // `paged`: the cache holds pages, so a plain list of branches elsewhere must not share the key.
    queryKey: queryKeys.branches.list({ paged: true }),
    queryFn: ({ pageParam, signal }) => listBranches(pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.meta.next_cursor,
  })

/** After a write: the list, and the person, whose own branches (and switcher) may have changed with it. */
function useRefresh() {
  const client = useQueryClient()
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.branches.all() }),
      client.invalidateQueries({ queryKey: queryKeys.auth.me() }),
    ])
}

/** The form shows the failure itself. */
export function useSaveBranch(id: string | undefined, onError: (error: Error) => void) {
  return useMutation({
    mutationFn: (input: BranchInput) => saveBranch(input, id),
    meta: { done: 'common.saved', handlesError: true },
    onSuccess: useRefresh(),
    onError,
  })
}

export function useSetBranchActive() {
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => setBranchActive(id, active),
    meta: { done: 'common.saved' },
    onSuccess: useRefresh(),
  })
}
