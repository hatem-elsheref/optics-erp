import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { queryKeys } from '@/api/queryKeys'
import { useActiveBranch } from '@/lib/useActiveBranch'

import { getDashboard } from './api'

/**
 * Fresh enough for half a minute, and read again whenever the person comes back to the tab. What runs low in the
 * active branch, and the transfers on their way to it, join `attention` as items of their own (never a zero).
 */
export function useDashboard() {
  const query = useQuery({
    queryKey: queryKeys.dashboard(),
    queryFn: ({ signal }) => getDashboard(signal),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })
  const branchId = useActiveBranch()
  const low = (branchId && query.data?.low_stock_by_branch?.[branchId]) || 0
  const incoming = (branchId && query.data?.transfers_incoming_by_branch?.[branchId]) || 0
  const data = useMemo(() => {
    if (!query.data || (low === 0 && incoming === 0)) return query.data
    const added = [
      ...(low > 0 ? [{ code: 'low_stock', params: { count: low } }] : []),
      ...(incoming > 0 ? [{ code: 'transfers_incoming', params: { count: incoming } }] : []),
    ]
    return { ...query.data, attention: [...query.data.attention, ...added] }
  }, [query.data, low, incoming])
  return { ...query, data }
}
