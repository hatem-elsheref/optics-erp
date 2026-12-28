/** Reads are tenant-wide; every write takes the `branchId` it is made in (sent as X-Branch-Id). */
import { apiJson } from '@/api/http'
import type { CustomerPage, CustomerRow } from '@/lib/customers'
import { withQuery } from '@/lib/paging'

export type { CustomerRow }

export type Gender = 'male' | 'female'
export const RELATIONSHIPS = ['spouse', 'child', 'parent', 'sibling', 'other'] as const
export type Relationship = (typeof RELATIONSHIPS)[number]

export type FamilyMember = {
  id: string
  code: string
  name: string
  relationship: Relationship | 'holder' | null
  mobile: string | null
  archived_at: string | null
}

/** Backend `CustomerResource`: a customer's page. */
export type Customer = Omit<CustomerRow, 'family'> & {
  mobile_alt: string | null
  contact_phone: string | null
  gender: Gender | null
  birth_date: string | null
  birth_date_estimated: boolean
  age: number | null
  notes: string | null
  whatsapp_opt_in: boolean
  whatsapp_opt_in_at: string | null
  relationship: FamilyMember['relationship']
  family: { id: string; name: string | null; holder_id: string; members: FamilyMember[] } | null
  latest_prescription: { id: string; number: string; examined_on: string } | null
  created_at: string | null
  updated_at: string | null
}

/** What create takes and update changes. The birth date comes as a date or as an age, never both. */
export type CustomerInput = {
  name: string
  mobile: string | null
  mobile_alt: string | null
  gender: Gender | null
  age?: number
  birth_date?: string | null
  notes: string | null
  whatsapp_opt_in: boolean
}

/** `GET /api/customers/lookup`: who already has a number (archived ones too). */
export type LookupMatch = {
  id: string
  code: string
  name: string
  family_id: string | null
  archived_at: string | null
}

/** `GET /api/customers` filters. Empty means not set; `sort` is `-created_at` (default), `name`, `code`, `last_exam`. */
export type CustomerFilters = { q: string; due: string; has_family: string; archived: string; sort: string }
export const CUSTOMER_FILTERS = [
  'q',
  'due',
  'has_family',
  'archived',
  'sort',
] as const satisfies readonly (keyof CustomerFilters)[]
export const CUSTOMER_SORT = '-created_at'

export type CustomerQuery = Partial<CustomerFilters> & { page?: string; per_page?: string }

export const listCustomerPage = (query: CustomerQuery, signal: AbortSignal) =>
  apiJson<CustomerPage>(withQuery('/api/customers', query), { signal })

export const getCustomer = (id: string, signal: AbortSignal) =>
  apiJson<{ data: Customer }>(`/api/customers/${id}`, { signal })

export const lookupPhone = (phone: string, signal: AbortSignal) =>
  apiJson<{ data: LookupMatch[] }>(withQuery('/api/customers/lookup', { phone }), { signal })

export const createCustomer = (input: CustomerInput, branchId: string) =>
  apiJson<{ data: Customer }>('/api/customers', { method: 'POST', body: input, branchId })

export const updateCustomer = (id: string, input: Partial<CustomerInput>, branchId: string) =>
  apiJson<{ data: Customer }>(`/api/customers/${id}`, { method: 'PATCH', body: input, branchId })

/**
 * A new customer in `holderId`'s family (made around them if they have none). Answers with `holderId`'s customer, and
 * the new one's id in `meta.member_id`.
 */
export const addNewFamilyMember = (
  holderId: string,
  input: CustomerInput & { relationship: Relationship },
  branchId: string,
) =>
  apiJson<{ data: Customer; meta: { member_id: string } }>(`/api/customers/${holderId}/family-members`, {
    method: 'POST',
    body: input,
    branchId,
  })

export const setCustomerArchived = (id: string, archived: boolean, branchId: string) =>
  apiJson<{ data: Customer }>(`/api/customers/${id}/${archived ? 'archive' : 'restore'}`, { method: 'POST', branchId })
