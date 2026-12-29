/**
 * Goods receipts and supplier returns. Lists and writes take the `branchId` they are made in (X-Branch-Id); one receipt
 * or return is read from any branch (a supplier's account is the shop's). Line costs are absent without
 * `purchases.manage` or `costs.view`.
 */
import { apiJson } from '@/api/http'
import { withQuery, type Paged } from '@/lib/paging'
import type { ReceiptRow } from '@/lib/suppliers'
import type { ProductKind } from '@/lib/variants'

export type { ReceiptRow }

export const RECEIPT_FILTERS = [
  'q',
  'status',
  'payment_status',
  'supplier_id',
  'from',
  'to',
  'all_branches',
  'sort',
] as const
export const RETURN_FILTERS = ['q', 'supplier_id', 'from', 'to'] as const
export type ReturnFilter = (typeof RETURN_FILTERS)[number]
export type ReceiptFilter = (typeof RECEIPT_FILTERS)[number]
export const RECEIPT_SORT = '-received_on'
export type ListQuery = Partial<Record<string, string>> & { page: string; per_page: string }

/** A variant and its product as a document line shows them (backend `VariantSummary`). */
export type LineItem = {
  variant: { id: string; sku: string; barcode: string | null; label: string | null; archived_at?: string | null }
  product: { id: string; code: string; name: string; kind: ProductKind; archived_at?: string | null }
}

type Person = { id: string; name: string } | null

/** Backend `ReceiptResource`. */
export type Receipt = Omit<ReceiptRow, 'lines_count'> & {
  supplier_invoice_date: string | null
  subtotal: string
  discount: string
  tax: string
  note: string | null
  user: Person
  posted_by: Person
  voided_by: Person
  voided_at: string | null
  void_reason: string | null
  updated_at: string
  lines: (LineItem & {
    id: string
    quantity: number
    /** Units its linked returns took back. */
    returned_quantity: number
    /** The current branch's shelf for the item. */
    location_here: string | null
    unit_cost?: string
    line_total?: string
    net_unit_cost?: string | null
    net_odd_unit_cost?: string | null
  })[]
}

/** `POST /api/receipts` and `PATCH /api/receipts/{id}` (the whole draft). */
export type ReceiptBody = {
  supplier_id: string
  supplier_invoice_no: string | null
  supplier_invoice_date: string | null
  received_on: string
  discount: string
  tax: string
  note: string | null
  lines: { variant_id: string; quantity: number; unit_cost: string }[]
}

export const listReceipts = (query: ListQuery, branchId: string, signal: AbortSignal) =>
  apiJson<Paged<ReceiptRow>>(withQuery('/api/receipts', query), { branchId, signal })

export const getReceipt = (id: string, branchId: string | undefined, signal: AbortSignal) =>
  apiJson<{ data: Receipt }>(`/api/receipts/${id}`, { branchId, signal })

export const saveReceipt = (id: string | null, body: ReceiptBody, branchId: string) =>
  apiJson<{ data: Receipt }>(id ? `/api/receipts/${id}` : '/api/receipts', {
    method: id ? 'PATCH' : 'POST',
    body,
    branchId,
  })

export const postReceipt = (id: string, branchId: string) =>
  apiJson<{ data: Receipt }>(`/api/receipts/${id}/post`, { method: 'POST', branchId })

export const voidReceipt = (id: string, reason: string, branchId: string) =>
  apiJson<{ data: Receipt }>(`/api/receipts/${id}/void`, { method: 'POST', body: { reason }, branchId })

export const deleteReceipt = (id: string, branchId: string) =>
  apiJson<{ data: null }>(`/api/receipts/${id}`, { method: 'DELETE', branchId })

/** The supplier's last invoiced unit cost of these variants (the receipt form's prefill). */
export type LastPrice = { variant_id: string; last_unit_cost: string; last_received_on: string }

export const lastPrices = (supplierId: string, variantIds: string[], signal?: AbortSignal) =>
  apiJson<{ data: LastPrice[] }>(
    withQuery(`/api/suppliers/${supplierId}/prices`, { variant_ids: variantIds.join(',') }),
    { signal },
  )

/** Backend `ReturnResource`; `lines` on the show only, `value` and line costs with a cost right. */
export type SupplierReturn = {
  id: string
  number: string
  supplier: { id: string; code: string; name: string }
  branch: { id: string; name: string; code: string }
  goods_receipt: { id: string; number: string | null } | null
  returned_on: string
  reason: string
  value?: string
  tax: string | null
  total: string
  created_at: string
  lines_count?: number
  user?: Person
  lines?: (LineItem & {
    id: string
    goods_receipt_line_id: string | null
    quantity: number
    unit_cost?: string
    odd_unit_cost?: string | null
    value?: string
  })[]
}

/** `POST /api/supplier-returns`. Linked: no `tax`, no line `unit_cost` (both come from the receipt). */
export type ReturnBody = {
  supplier_id: string
  goods_receipt_id: string | null
  returned_on: string
  reason: string
  tax?: string
  lines: { variant_id: string; quantity: number; unit_cost?: string }[]
  /** The form's ULID, the same on every try (backend `ClientRef`): a retry never records it twice. */
  client_ref?: string
}

export const listReturns = (query: ListQuery, signal: AbortSignal) =>
  apiJson<Paged<SupplierReturn>>(withQuery('/api/supplier-returns', query), { signal })

export const getReturn = (id: string, signal: AbortSignal) =>
  apiJson<{ data: SupplierReturn }>(`/api/supplier-returns/${id}`, { signal })

export const recordReturn = (body: ReturnBody, branchId: string) =>
  apiJson<{ data: SupplierReturn }>('/api/supplier-returns', { method: 'POST', body, branchId })
