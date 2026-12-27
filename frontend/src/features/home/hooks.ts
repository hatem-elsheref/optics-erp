import { useQuery } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'

import { getDashboard } from './api'

/** Fresh enough for half a minute, and read again whenever the person comes back to the tab. */
export const useDashboard = () =>
  useQuery({
    queryKey: queryKeys.dashboard(),
    queryFn: ({ signal }) => getDashboard(signal),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })
