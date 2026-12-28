/** The customer list row, read by the customers screen and by the command palette's customer search. Tenant-wide. */
import { useQuery } from '@tanstack/react-query'

import { apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'

import { withQuery, type Paged } from './paging'

/** Backend `CustomerListResource`. Dates are bare (`2026-12-28`). */
export type CustomerRow = {
  id: string
  code: string
  name: string
  mobile: string | null
  /** False for a number that is not an Egyptian mobile: stored as typed, shown with "unverified". */
  mobile_verified: boolean
  family: { id: string; size: number } | null
  last_exam_on: string | null
  next_exam_due_on: string | null
  created_branch: { id: string; name: string }
  archived_at: string | null
}

export type CustomerPage = Paged<CustomerRow>

/** The server searches (Arabic folding, every phone form, codes) from 2 characters; nothing is filtered here. */
export const CUSTOMER_SEARCH_MIN = 2

export const searchCustomers = (q: string, signal: AbortSignal, perPage = 10) =>
  apiJson<CustomerPage>(withQuery('/api/customers', { q, per_page: perPage }), { signal })

/**
 * A few customers matching `q` (already debounced by the caller), for quick pickers. Off below 2 characters, and no
 * previous answer is kept: a picker never shows matches for other text.
 */
export const useCustomerSearch = (q: string, enabled = true) =>
  useQuery({
    queryKey: queryKeys.customers.list({ quick: true, q }),
    queryFn: ({ signal }) => searchCustomers(q, signal),
    enabled: enabled && q.length >= CUSTOMER_SEARCH_MIN,
  })
