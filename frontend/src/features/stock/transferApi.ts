/**
 * Stock transfers between branches (backend `TransferController`). The active branch is the side a request stands on:
 * the source sends and cancels, the destination receives. Cost keys (`value`, a line's `unit_cost`) are absent without
 * `costs.view`.
 */
import { apiJson } from '@/api/http'
import type { BranchKind } from '@/lib/branches'
import { withQuery, type Paged } from '@/lib/paging'
import type { ProductKind } from '@/lib/variants'

export const TRANSFER_STATUSES = ['sent', 'received', 'cancelled'] as const
export type TransferStatus = (typeof TRANSFER_STATUSES)[number]

export const DIRECTIONS = ['in', 'out'] as const
export type Direction = (typeof DIRECTIONS)[number]

export const TRANSFER_FILTERS = ['direction', 'status'] as const
export type TransferQuery = Partial<Record<(typeof TRANSFER_FILTERS)[number], string>> & {
  page: string
  per_page: string
}

type BranchRef = { id: string; name: string; code: string }
type PersonRef = { id: string; name: string }

/** Backend `TransferListResource::header`: what the list and the page share. */
type TransferHeader = {
  id: string
  number: string
  status: TransferStatus
  from_branch: BranchRef
  to_branch: BranchRef
  note: string | null
  sent_by: PersonRef | null
  sent_at: string
  received_at: string | null
  cancelled_at: string | null
}

/** Backend `TransferListResource`: how many lines and units. */
export type TransferRow = TransferHeader & { lines_count: number; quantity: number }

export type TransferLine = {
  id: string
  variant: { id: string; sku: string; barcode: string | null; label: string | null }
  product: { id: string; code: string; name: string; kind: ProductKind }
  quantity: number
  /** The source's average cost when sent; only with `costs.view`. */
  unit_cost?: string
}

/** Backend `TransferResource`. */
export type Transfer = TransferHeader & {
  received_by: PersonRef | null
  cancelled_by: PersonRef | null
  /** What the goods were worth when sent (2 places); only with `costs.view`. */
  value?: string
  lines: TransferLine[]
  created_at: string
}

/** Backend `StoreTransferRequest`: one line per variant. */
export type TransferBody = {
  to_branch_id: string
  note: string | null
  lines: { variant_id: string; quantity: number }[]
  /** The form's ULID, the same on every try (backend `ClientRef`): a retry never records it twice. */
  client_ref?: string
}

/** `GET /api/stock/transfer-destinations`: an active branch of the shop other than the current one. */
export type Destination = { id: string; code: string; name: string; kind: BranchKind }

export const listTransfers = (query: TransferQuery, branchId: string, signal: AbortSignal) =>
  apiJson<Paged<TransferRow>>(withQuery('/api/stock/transfers', query), { branchId, signal })

export const getTransfer = (id: string, branchId: string | undefined, signal: AbortSignal) =>
  apiJson<{ data: Transfer }>(`/api/stock/transfers/${id}`, { branchId, signal })

export const listDestinations = (branchId: string, signal: AbortSignal) =>
  apiJson<{ data: Destination[] }>('/api/stock/transfer-destinations', { branchId, signal })

export const sendTransfer = (body: TransferBody, branchId: string) =>
  apiJson<{ data: Transfer }>('/api/stock/transfers', { body, branchId })

/** Receive (at the destination) or cancel (at the source); anything but `sent` is `not_in_transit`. */
export const stepTransfer = (id: string, step: 'receive' | 'cancel', branchId: string) =>
  apiJson<{ data: Transfer }>(`/api/stock/transfers/${id}/${step}`, { method: 'POST', branchId })
