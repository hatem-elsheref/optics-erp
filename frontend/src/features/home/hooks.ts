import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { queryKeys } from '@/api/queryKeys'
import { useActiveBranch } from '@/lib/useActiveBranch'

import { getDashboard } from './api'

/**
 * Fresh enough for half a minute, and read again whenever the person comes back to the tab. What runs low in the
 * active branch joins `attention` as one more item.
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
  const data = useMemo(
    () =>
      query.data && low > 0
        ? { ...query.data, attention: [...query.data.attention, { code: 'low_stock', params: { count: low } }] }
        : query.data,
    [query.data, low],
  )
  return { ...query, data }
}
