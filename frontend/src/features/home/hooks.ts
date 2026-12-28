import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { queryKeys } from '@/api/queryKeys'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'

import { getDashboard, getLowStock } from './api'

/** Kept under the branch's stock, so a stock write reads it again. */
function useLowStock() {
  const { can } = useAuth()
  const branchId = useActiveBranch()
  return useQuery({
    queryKey: queryKeys.branchDomain('stock').list(branchId ?? '', { low: true }),
    queryFn: ({ signal }) => getLowStock(branchId!, signal),
    enabled: branchId !== null && can('products.view'),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })
}

/**
 * Fresh enough for half a minute, and read again whenever the person comes back to the tab. What runs low in the
 * branch joins `attention` as one more item.
 */
export function useDashboard() {
  const query = useQuery({
    queryKey: queryKeys.dashboard(),
    queryFn: ({ signal }) => getDashboard(signal),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })
  const low = useLowStock().data ?? 0
  const data = useMemo(
    () =>
      query.data && low > 0
        ? { ...query.data, attention: [...query.data.attention, { code: 'low_stock', params: { count: low } }] }
        : query.data,
    [query.data, low],
  )
  return { ...query, data }
}
