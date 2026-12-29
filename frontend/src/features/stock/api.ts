/**
 * The current branch's stock. Reads and writes take the `branchId` they are about (X-Branch-Id). Cost keys are absent
 * without `costs.view`.
 */
import { apiJson } from '@/api/http'
import { withQuery, type PageMeta, type Paged } from '@/lib/paging'
import type { ProductKind, StockStatus, VariantLookup } from '@/lib/variants'

export const STATUSES = ['in', 'low', 'out'] as const

export const STOCK_FILTERS = ['q', 'status', 'kind', 'brand_id', 'sort'] as const
export type StockFilters = Partial<Record<(typeof STOCK_FILTERS)[number], string>>
export type StockQuery = StockFilters & { page: string; per_page: string }

/** Backend `StockLevelResource`: one variant in the branch. */
export type StockRow = {
  variant: { id: string; sku: string; barcode: string | null; label: string | null }
  product: {
    id: string
    code: string
    name: string
    kind: ProductKind
    brand: { id: string; name: string } | null
  }
  quantity: number
  /** The one in force: the branch's own, else the item's. */
  reorder_point: number | null
  /** The branch's own alone. */
  branch_reorder_point: number | null
  location: string | null
  status: StockStatus
  /** Sent to this branch and not yet received; not part of `quantity`. */
  in_transit: number
  avg_cost?: string
  value?: string
}

/** A page of levels, with what each status holds under the same search, kind and brand. */
export type StockList = { data: StockRow[]; meta: PageMeta & { counts: Record<StockStatus, number> } }

export const REASONS = ['opening', 'count_correction', 'damaged', 'lost', 'found', 'other'] as const
export type Reason = (typeof REASONS)[number]

/** Backend `StoreAdjustmentRequest`. `unit_cost` only on a line coming in, and only with `costs.view`. */
export type AdjustmentBody = {
  reason: Reason
  adjusted_on: string
  note: string | null
  lines: { variant_id: string; quantity: number; unit_cost?: string }[]
}

/** Backend `AdjustmentResource`. A loss's quantity comes back negative. */
export type Adjustment = {
  id: string
  number: string
  reason: Reason
  adjusted_on: string
  note: string | null
  user: { id: string; name: string }
  branch: { id: string; name: string; code: string }
  lines: {
    id: string
    variant: { id: string; sku: string; barcode: string | null; label: string | null }
    product: { id: string; code: string; name: string; kind: ProductKind }
    quantity: number
    unit_cost?: string | null
  }[]
  created_at: string
}

export const listStock = (query: StockQuery, branchId: string, signal: AbortSignal) =>
  apiJson<StockList>(withQuery('/api/stock', query), { branchId, signal })

/** Backend `UpdateStockLevelRequest`: a key left out stays as it is, null clears it. */
export type ShelfBody = { location?: string | null; reorder_point?: number | null }

export const setShelf = (variantId: string, body: ShelfBody, branchId: string) =>
  apiJson<{ data: { variant_id: string } & Required<ShelfBody> }>(`/api/stock/levels/${variantId}`, {
    method: 'PATCH',
    body,
    branchId,
  })

/** Backend `AdjustmentListResource`. */
export type AdjustmentRow = {
  id: string
  number: string
  reason: Reason
  adjusted_on: string
  note: string | null
  user: { id: string; name: string }
  lines_count: number
  created_at: string
}

/** The branch's adjustments, newest first. */
export const listAdjustments = (query: { page: string; per_page: string }, branchId: string, signal: AbortSignal) =>
  apiJson<Paged<AdjustmentRow>>(withQuery('/api/stock/adjustments', query), { branchId, signal })

export const getValuation = (signal: AbortSignal) =>
  apiJson<{ data: { branch: { id: string }; quantity: number; value: string }[] }>('/api/stock/valuation', { signal })

export const recordAdjustment = (body: AdjustmentBody, branchId: string) =>
  apiJson<{ data: Adjustment }>('/api/stock/adjustments', { body, branchId })

export const getAdjustment = (id: string, signal: AbortSignal) =>
  apiJson<{ data: Adjustment }>(`/api/stock/adjustments/${id}`, { signal })

/** `GET /api/variants?ids=` takes this many at once. */
const IDS_PER_REQUEST = 200

/** These variants with their products, archived ones too; unknown ids are left out. One request per 200. */
export async function variantsByIds(ids: string[], signal?: AbortSignal): Promise<VariantLookup[]> {
  const blocks = Array.from({ length: Math.ceil(ids.length / IDS_PER_REQUEST) }, (_, i) =>
    ids.slice(i * IDS_PER_REQUEST, (i + 1) * IDS_PER_REQUEST),
  )
  const answers = await Promise.all(
    blocks.map((block) =>
      apiJson<{ data: VariantLookup[] }>(withQuery('/api/variants', { ids: block.join(',') }), { signal }),
    ),
  )
  return answers.flatMap((answer) => answer.data)
}
