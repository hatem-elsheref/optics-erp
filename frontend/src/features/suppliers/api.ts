/** Reads are shop-wide (a supplier's account is the shop's); every write takes the `branchId` it is made in. */
import { apiJson } from '@/api/http'
import { withQuery, type Paged } from '@/lib/paging'
import type { ProductKind } from '@/lib/variants'
import { listSuppliers, type PaymentMethod, type ReceiptRow, type Supplier } from '@/lib/suppliers'

export type { PaymentMethod, ReceiptRow, Supplier }

/** `GET /api/suppliers` filters. `sort`: `name` (default) | `-balance` (owed most) | `-last_activity`, and reversed. */
export type SupplierFilters = { q: string; archived: string; sort: string }
export const SUPPLIER_FILTERS = ['q', 'archived', 'sort'] as const satisfies readonly (keyof SupplierFilters)[]
export const SUPPLIER_SORT = 'name'
export type SupplierQuery = Partial<SupplierFilters> & { page?: string; per_page?: string }

/** What create takes and update changes; blanks as null. */
export type SupplierInput = {
  name: string
  mobile: string | null
  phone_alt: string | null
  address: string | null
  tax_id: string | null
  notes: string | null
}

export const listSupplierPage = (query: SupplierQuery, signal: AbortSignal) => listSuppliers(query, signal)

export const getSupplier = (id: string, signal: AbortSignal) =>
  apiJson<{ data: Supplier }>(`/api/suppliers/${id}`, { signal })

export const createSupplier = (input: SupplierInput, branchId: string) =>
  apiJson<{ data: Supplier }>('/api/suppliers', { method: 'POST', body: input, branchId })

export const updateSupplier = (id: string, input: SupplierInput, branchId: string) =>
  apiJson<{ data: Supplier }>(`/api/suppliers/${id}`, { method: 'PATCH', body: input, branchId })

export const setSupplierArchived = (id: string, archived: boolean, branchId: string) =>
  apiJson<{ data: Supplier }>(`/api/suppliers/${id}/${archived ? 'archive' : 'restore'}`, { method: 'POST', branchId })

/** Signed: positive, the shop owed the supplier; negative, the supplier owed the shop. Once. */
export const setOpeningBalance = (id: string, body: { amount: string; occurred_on: string }, branchId: string) =>
  apiJson<{ data: Supplier }>(`/api/suppliers/${id}/opening-balance`, { method: 'POST', body, branchId })

export const LEDGER_TYPES = ['opening', 'receipt', 'receipt_void', 'return', 'payment', 'payment_void'] as const
export type LedgerType = (typeof LEDGER_TYPES)[number]

/** Backend `StatementLineResource`: `credit` = the shop came to owe more, `debit` = less; the other one null. */
export type StatementLine = {
  id: string
  date: string
  type: LedgerType
  number: string | null
  source: { type: string; id: string }
  branch: { id: string; name: string; code: string } | null
  debit: string | null
  credit: string | null
  balance: string
}

export type StatementPage = Paged<StatementLine> & {
  meta: Paged<StatementLine>['meta'] & { opening_balance: string; closing_balance: string }
}

export type Range = { from?: string; to?: string }
type PageQuery = { page?: string; per_page?: string }

export const getStatement = (id: string, query: Range & PageQuery, signal: AbortSignal) =>
  apiJson<StatementPage>(withQuery(`/api/suppliers/${id}/statement`, query), { signal })

export const statementExportPath = (id: string) => `/api/suppliers/${id}/statement/export`

/** A variant and its product as a receipt line shows them (`VariantSummary`). */
export type ItemSummary = {
  variant: { id: string; sku: string; barcode: string | null; label: string | null; archived_at: string | null }
  product: { id: string; code: string; name: string; kind: ProductKind }
}

/** `value` is absent without `purchases.manage` or `costs.view`. */
export type PurchasedMonth = { month: string; receipts: number; quantity: number; value?: string }
export type PurchasedItem = ItemSummary & {
  quantity: number
  last_received_on: string
  value?: string
  last_unit_cost?: string
}

export const getPurchases = <Row>(id: string, query: Range & PageQuery & { group: string }, signal: AbortSignal) =>
  apiJson<Paged<Row>>(withQuery(`/api/suppliers/${id}/purchases`, query), { signal })

export type ItemPrice = ItemSummary & { variant_id: string; last_unit_cost: string; last_received_on: string }

export const getPrices = (id: string, query: { q?: string } & PageQuery, signal: AbortSignal) =>
  apiJson<Paged<ItemPrice>>(withQuery(`/api/suppliers/${id}/prices`, query), { signal })

export type OutstandingPage = Paged<ReceiptRow> & { meta: Paged<ReceiptRow>['meta'] & { left: string } }

export const getOutstanding = (id: string, query: PageQuery, signal: AbortSignal) =>
  apiJson<OutstandingPage>(withQuery(`/api/suppliers/${id}/outstanding`, query), { signal })

/** Backend `PaymentResource` as listed. */
export type Payment = {
  id: string
  number: string
  status: 'posted' | 'void'
  supplier: { id: string; code: string; name: string }
  branch: { id: string; name: string; code: string }
  amount: string
  allocated: string
  method: PaymentMethod
  reference: string | null
  cheque_no: string | null
  cheque_due_on: string | null
  paid_on: string
  note: string | null
  voided_at: string | null
  void_reason: string | null
  created_at: string
}

export type PaymentBody = {
  supplier_id: string
  amount: string
  method: PaymentMethod
  paid_on: string
  reference: string | null
  cheque_no: string | null
  cheque_due_on: string | null
  note: string | null
  /** Absent: oldest receipts first; `[]`: an advance, nothing allocated; else exactly these. */
  allocations?: { receipt_id: string; amount: string }[]
  /** The form's ULID, the same on every try (backend `ClientRef`): a retry never records it twice. */
  client_ref?: string
}

export const listPayments = (query: { supplier_id: string } & PageQuery, signal: AbortSignal) =>
  apiJson<Paged<Payment>>(withQuery('/api/supplier-payments', query), { signal })

export const recordPayment = (body: PaymentBody, branchId: string) =>
  apiJson<{ data: Payment }>('/api/supplier-payments', { method: 'POST', body, branchId })

export const voidPayment = (id: string, reason: string, branchId: string) =>
  apiJson<{ data: Payment }>(`/api/supplier-payments/${id}/void`, { method: 'POST', body: { reason }, branchId })

/** Backend `ReturnResource` as listed (`value` only with a cost right). */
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
  lines_count: number
}

export const listReturns = (query: { supplier_id: string } & PageQuery, signal: AbortSignal) =>
  apiJson<Paged<SupplierReturn>>(withQuery('/api/supplier-returns', query), { signal })
