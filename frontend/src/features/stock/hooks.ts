import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'
import { useActiveBranch } from '@/lib/useActiveBranch'

import {
  getAdjustment,
  getValuation,
  listStock,
  recordAdjustment,
  STATUSES,
  type AdjustmentBody,
  type StockFilters,
  type StockQuery,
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

/** How many variants each status holds under the other filters; undefined while unknown. */
export function useStockCounts({ q, kind, brand_id }: StockFilters) {
  const branchId = useActiveBranch()
  return useQueries({
    queries: STATUSES.map((status) => {
      // The smallest page: only `meta.total` is wanted.
      const query: StockQuery = { q, kind, brand_id, status, page: '1', per_page: '10' }
      return {
        queryKey: stock.list(branchId ?? '', { count: true, ...query }),
        queryFn: ({ signal }: { signal: AbortSignal }) => listStock(query, branchId!, signal),
        enabled: branchId !== null,
      }
    }),
    combine: (results) =>
      Object.fromEntries(STATUSES.map((status, index) => [status, results[index]?.data?.meta.total])),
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
    onSuccess: (_data, { branchId }) => void client.invalidateQueries({ queryKey: stock.all(branchId) }),
  })
}
