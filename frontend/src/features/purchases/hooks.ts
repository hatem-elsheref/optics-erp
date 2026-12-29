import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'
import { useActiveBranch } from '@/lib/useActiveBranch'

import {
  deleteReceipt,
  getReceipt,
  getReturn,
  listReceipts,
  listReturns,
  postReceipt,
  recordReturn,
  saveReceipt,
  voidReceipt,
  type ListQuery,
  type ReceiptBody,
  type ReturnBody,
} from './api'

/**
 * Receipts are keyed per branch (`branchDomain('receipts')`): a payment in any branch refreshes them all
 * (`inEveryBranch('receipts')`), as a receipt write does here.
 */
const receipts = queryKeys.branchDomain('receipts')

/** One page of the active branch's receipts (or every allowed branch's with `all_branches`). */
export function useReceipts(query: ListQuery) {
  const branchId = useActiveBranch()
  return useQuery({
    queryKey: receipts.list(branchId ?? '', { paged: true, ...query }),
    queryFn: ({ signal }) => listReceipts(query, branchId!, signal),
    enabled: branchId !== null,
    placeholderData: keepPreviousData,
  })
}

/**
 * One receipt, from whatever branch it belongs to. `fresh` asks the server again on every mount, even when the cached
 * copy is still fresh by `staleTime` (a form seeded from it must not start from what someone else changed since).
 */
export function useReceipt(id: string, { fresh = false }: { fresh?: boolean } = {}) {
  const branchId = useActiveBranch()
  return useQuery({
    queryKey: receipts.detail(branchId ?? '', id),
    queryFn: async ({ signal }) => (await getReceipt(id, branchId ?? undefined, signal)).data,
    enabled: id !== '',
    refetchOnMount: fresh ? 'always' : true,
  })
}

export const useReturnsList = (query: ListQuery) =>
  useQuery({
    queryKey: queryKeys.supplierReturns.list({ paged: true, ...query }),
    queryFn: ({ signal }) => listReturns(query, signal),
    placeholderData: keepPreviousData,
  })

export const useReturn = (id: string) =>
  useQuery({
    queryKey: queryKeys.supplierReturns.detail(id),
    queryFn: async ({ signal }) => (await getReturn(id, signal)).data,
  })

/**
 * After a receipt or return write: receipts of every branch, the suppliers (balance, statement, outstanding, last
 * prices), returns, the branch's stock and the dashboard. Not awaited.
 */
export function usePurchaseRefresh() {
  const client = useQueryClient()
  return (branchId: string) => {
    void client.invalidateQueries({ predicate: queryKeys.inEveryBranch('receipts') })
    void client.invalidateQueries({ queryKey: queryKeys.suppliers.all() })
    void client.invalidateQueries({ queryKey: queryKeys.supplierReturns.all() })
    void client.invalidateQueries({ queryKey: queryKeys.branchDomain('stock').all(branchId) })
    void client.invalidateQueries({ queryKey: queryKeys.dashboard() })
  }
}

type Write = { branchId: string }

/**
 * Save the draft (new, or the whole draft replaced) and, with `post`, post it. Once saved, a failed post leaves the
 * draft saved: the form keeps its id and a retry replaces it. The form shows failures itself.
 */
export function useSubmitReceipt(onSaved: (id: string) => void) {
  const refresh = usePurchaseRefresh()
  return useMutation({
    mutationFn: async ({
      id,
      body,
      post,
      branchId,
    }: Write & { id: string | null; body: ReceiptBody; post: boolean }) => {
      const { data: draft } = await saveReceipt(id, body, branchId)
      onSaved(draft.id)
      return post ? (await postReceipt(draft.id, branchId)).data : draft
    },
    meta: { handlesError: true },
    onSettled: (_data, _error, { branchId }) => refresh(branchId),
  })
}

export function usePostReceipt() {
  const refresh = usePurchaseRefresh()
  return useMutation({
    mutationFn: ({ id, branchId }: Write & { id: string }) => postReceipt(id, branchId),
    meta: { handlesError: true },
    onSettled: (_data, _error, { branchId }) => refresh(branchId),
  })
}

export function useVoidReceipt() {
  const refresh = usePurchaseRefresh()
  return useMutation({
    mutationFn: ({ id, reason, branchId }: Write & { id: string; reason: string }) => voidReceipt(id, reason, branchId),
    meta: { done: 'purchases.view.voided', handlesError: true },
    onSuccess: (_data, { branchId }) => refresh(branchId),
  })
}

export function useDeleteReceipt() {
  const refresh = usePurchaseRefresh()
  return useMutation({
    mutationFn: ({ id, branchId }: Write & { id: string }) => deleteReceipt(id, branchId),
    meta: { done: 'purchases.view.deleted' },
    onSuccess: (_data, { branchId }) => refresh(branchId),
  })
}

/** The form shows the failure itself (`return_exceeds_receipt` on its line). */
export function useRecordReturn() {
  const refresh = usePurchaseRefresh()
  return useMutation({
    mutationFn: ({ body, branchId }: Write & { body: ReturnBody }) => recordReturn(body, branchId),
    meta: { handlesError: true },
    onSuccess: (_data, { branchId }) => refresh(branchId),
  })
}
