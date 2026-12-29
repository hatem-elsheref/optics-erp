/**
 * Suppliers and their receipts as more than one screen reads them (the suppliers screens, the purchases screens'
 * pickers). Shop-wide: a supplier's account is the shop's, whatever branch is active.
 */
import { useQuery } from '@tanstack/react-query'

import { apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'

import { allPages } from './allPages'
import { withQuery, type Paged } from './paging'
import { compareMoney } from './money'

export const supplierPath = (supplier: { id: string }) => `/suppliers/${supplier.id}`
export const receiptPath = (receipt: { id: string }) => `/purchases/${receipt.id}`
export const returnPath = (supplierReturn: { id: string }) => `/purchases/returns/${supplierReturn.id}`

/** Backend `SupplierResource`. `balance` is what the shop owes (negative: the supplier owes the shop). */
export type Supplier = {
  id: string
  code: string
  name: string
  mobile: string | null
  mobile_verified: boolean
  phone_alt: string | null
  address: string | null
  tax_id: string | null
  notes: string | null
  balance: string
  opening_balance_set: boolean
  archived_at: string | null
  /** The latest ledger date (`2026-12-28`), null before anything was recorded. */
  last_activity_on: string | null
}

export type SupplierPage = Paged<Supplier>

export const listSuppliers = (query: Record<string, string | number | undefined>, signal: AbortSignal) =>
  apiJson<SupplierPage>(withQuery('/api/suppliers', query), { signal })

/** Every active supplier by name, for pickers (receipts, returns). */
export const useAllSuppliers = (enabled = true) =>
  useQuery({
    queryKey: queryKeys.suppliers.list({ all: true }),
    queryFn: ({ signal }) => allPages((page) => listSuppliers({ page, per_page: 100 }, signal)),
    enabled,
  })

export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'instapay', 'wallet', 'cheque'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

/** Backend `ReceiptListResource`: a receipt in a list (outstanding, receipts). Amounts are owed money, not cost. */
export type ReceiptRow = {
  id: string
  number: string | null
  status: 'draft' | 'posted' | 'void'
  /** Posted receipts only, by what is left. */
  payment_status: 'unpaid' | 'partial' | 'paid' | null
  supplier: { id: string; code: string; name: string }
  branch: { id: string; name: string; code: string }
  supplier_invoice_no: string | null
  received_on: string
  total: string
  paid: string
  returned: string
  left: string
  lines_count: number
  posted_at: string | null
  created_at: string
}

/**
 * What a posted receipt's badge says. A receipt whose goods all went back reports `paid` (nothing left), which would
 * claim money was paid: it reads "returned" instead (owner ruling, review of Task 5).
 */
export function receiptState(receipt: Pick<ReceiptRow, 'payment_status' | 'returned' | 'total'>) {
  if (receipt.payment_status === null) return null
  // A figure that is not a number claims nothing: the server's status stands.
  const returnedSome = compareMoney(receipt.returned, '0') === 1
  const returnedAll = compareMoney(receipt.returned, receipt.total)
  if (returnedSome && (returnedAll === 0 || returnedAll === 1)) return 'returned'
  return receipt.payment_status
}
