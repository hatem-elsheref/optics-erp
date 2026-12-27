import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'

import { listAuditEvents, type AuditFilters } from './api'

/** The server refuses dates up to 2000-01-01, and a year being typed passes through such values. */
export const EARLIEST_DATE = '2000-01-02'

/** What a request takes: the set filters, without a date still being typed. */
export function sent(filters: AuditFilters): Partial<AuditFilters> {
  return Object.fromEntries(
    Object.entries(filters).filter(
      ([name, value]) => value !== '' && ((name !== 'from' && name !== 'to') || value >= EARLIEST_DATE),
    ),
  )
}

/** One page of the trail, newest first; the filters and the page are part of the key. */
export function useAuditEvents(filters: AuditFilters, paging: { page: string; per_page: string }) {
  const query = { ...sent(filters), ...paging }
  return useQuery({
    queryKey: queryKeys.auditEvents.list({ paged: true, ...query }),
    queryFn: ({ signal }) => listAuditEvents(query, signal),
    // Every write anywhere adds to the trail, so what was read before is never taken as current.
    refetchOnMount: 'always',
    placeholderData: keepPreviousData,
  })
}
