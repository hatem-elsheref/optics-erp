import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'
import { useActiveBranch } from '@/lib/useActiveBranch'

import {
  getAdjustment,
  getValuation,
  listAdjustments,
  listStock,
  recordAdjustment,
  setShelf,
  type AdjustmentBody,
  type ShelfBody,
  type StockQuery,
  variantsByIds,
} from './api'

/** A branch's levels, its value and its documents: all invalidated by a stock write (`stock.all(branchId)`). */
const stock = queryKeys.branchDomain('stock')

/** One page of the active branch's levels. */
export function useStock(query: StockQuery) {
  const branchId = useActiveBranch()
  return useQuery({
    queryKey: stock.list(branchId ?? '', { levels: true, ...query }),
    queryFn: ({ signal }) => listStock(query, branchId!, signal),
    enabled: branchId !== null,
    placeholderData: keepPreviousData,
  })
}

/** What the active branch's stock is worth; ask only with `costs.view`. */
export function useStockValue(enabled: boolean) {
  const branchId = useActiveBranch()
  return useQuery({
    queryKey: stock.list(branchId ?? '', { valuation: true }),
    queryFn: async ({ signal }) =>
      (await getValuation(signal)).data.find((row) => row.branch.id === branchId)?.value ?? null,
    enabled: enabled && branchId !== null,
  })
}

export function useAdjustments(query: { page: string; per_page: string }) {
  const branchId = useActiveBranch()
  return useQuery({
    queryKey: stock.list(branchId ?? '', { adjustments: true, ...query }),
    queryFn: ({ signal }) => listAdjustments(query, branchId!, signal),
    enabled: branchId !== null,
    placeholderData: keepPreviousData,
  })
}

export function useAdjustment(id: string) {
  const branchId = useActiveBranch()
  return useQuery({
    queryKey: stock.detail(branchId ?? '', id),
    queryFn: async ({ signal }) => (await getAdjustment(id, signal)).data,
  })
}

/** Saves an adjustment. The form shows its own failures. */
export function useRecordAdjustment() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ body, branchId }: { body: AdjustmentBody; branchId: string }) => recordAdjustment(body, branchId),
    meta: { done: 'common.saved', handlesError: true },
    onSuccess: (_data, { branchId }) => {
      void client.invalidateQueries({ queryKey: stock.all(branchId) })
      void client.invalidateQueries({ queryKey: queryKeys.dashboard() })
    },
  })
}

/** Saves a variant's shelf and reorder point. The form shows its own failures. */
export function useSetShelf() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ variantId, body, branchId }: { variantId: string; body: ShelfBody; branchId: string }) =>
      setShelf(variantId, body, branchId),
    meta: { done: 'common.saved', handlesError: true },
    onSuccess: (_data, { branchId }) => {
      void client.invalidateQueries({ queryKey: stock.all(branchId) })
      // The reorder point decides what runs low.
      void client.invalidateQueries({ queryKey: queryKeys.dashboard() })
    },
  })
}

/** The variants chosen for labels. The catalog is shop-wide, so the key is too. */
export const useLabelVariants = (ids: string[]) =>
  useQuery({
    queryKey: queryKeys.catalog.list({ labels: ids }),
    queryFn: ({ signal }) => variantsByIds(ids, signal),
    enabled: ids.length > 0,
  })
