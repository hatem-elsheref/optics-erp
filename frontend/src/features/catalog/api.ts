/**
 * Products are shop-wide; the stock beside them is a branch's. A read takes the `branchId` whose stock is wanted (sent
 * as X-Branch-Id), a write the one it is made in. Cost keys are absent without `costs.view`.
 */
import { apiJson } from '@/api/http'
import { withQuery, type Paged } from '@/lib/paging'

export const KINDS = ['frame', 'sunglasses', 'spectacle_lens', 'contact_lens', 'solution', 'accessory'] as const
export type ProductKind = (typeof KINDS)[number]
export type StockStatus = 'in' | 'low' | 'out'

export const PRODUCT_FILTERS = ['q', 'kind', 'brand_id', 'stock', 'archived'] as const
export type ProductFilters = Partial<Record<(typeof PRODUCT_FILTERS)[number], string>>
export type ProductQuery = ProductFilters & { page: string; per_page: string }

export type Brand = { id: string; name: string }

/** Backend `ProductListResource`. */
export type ProductRow = {
  id: string
  code: string
  kind: ProductKind
  name: string
  brand: Brand | null
  price: string
  stock_mode: 'stocked' | 'ordered'
  variants_count: number
  quantity_here: number
  /** The branch's; null for a lens ordered from the lab. */
  stock_status: StockStatus | null
  archived_at: string | null
}

/** Backend `VariantResource`: `price` is what it sells for; optical values are fixed-decimal strings. */
export type Variant = {
  id: string
  sku: string
  barcode: string | null
  barcode_source: 'supplier' | 'generated' | null
  label: string | null
  price: string
  price_override: string | null
  reorder_point: number | null
  archived_at: string | null
  /** The branch asked for; both absent when the product was read without one. */
  quantity_here?: number
  stock_status?: StockStatus
}

/** Backend `ProductResource`: the page's product with every variant, archived ones too. */
export type Product = {
  id: string
  code: string
  kind: ProductKind
  name: string
  description: string | null
  brand: Brand | null
  stock_mode: 'stocked' | 'ordered'
  price: string
  vat_rate: string
  eta_item_code: string | null
  unit: string
  reorder_point: number | null
  material: string | null
  rim: string | null
  gender: string | null
  lens_design: string | null
  lens_index: string | null
  coatings: string[] | null
  replacement: string | null
  pack_size: number | null
  variants: Variant[]
  archived_at: string | null
}

export type BranchHolding = {
  branch: { id: string; name: string; code: string }
  quantity: number
  reorder_point: number | null
  status: StockStatus
  avg_cost?: string
  value?: string
}

export type Movement = {
  id: string
  type: string
  quantity: number
  quantity_after: number
  occurred_at: string
  user: { id: string; name: string } | null
  source: { type: string; id: string; number: string | null; date: string | null }
  note: string | null
  unit_cost?: string
  avg_cost_after?: string
}

const at = (branchId: string | null) => branchId ?? undefined

export const listProducts = (query: ProductQuery, branchId: string | null, signal: AbortSignal) =>
  apiJson<Paged<ProductRow>>(withQuery('/api/products', query), { branchId: at(branchId), signal })

export const getProduct = (id: string, branchId: string | null, signal: AbortSignal) =>
  apiJson<{ data: Product }>(`/api/products/${id}`, { branchId: at(branchId), signal })

/** What `POST /api/products` and `PATCH /api/products/{id}` take; another kind's fields are left out. */
export type ProductBody = {
  kind: ProductKind
  brand_id: string | null
  name: string
  description: string | null
  stock_mode: 'stocked' | 'ordered'
  price: string
  vat_rate: string
  eta_item_code: string | null
  reorder_point: number | null
  material?: string | null
  rim?: string | null
  gender?: string | null
  lens_design?: string | null
  lens_index?: string | null
  coatings?: string[] | null
  replacement?: string | null
  pack_size?: number | null
}

/** One variant to add: only what was given. */
export type NewVariant = {
  color_name?: string
  color_code?: string
  eye_size?: string
  bridge?: string
  temple?: string
  barcode?: string
  price?: string
}
export type GridBody = Partial<
  Record<'sph_from' | 'sph_to' | 'cyl_from' | 'cyl_to' | 'axis' | 'add' | 'bc' | 'dia', string>
>
export type NewVariants = { variants: NewVariant[] } | { grid: GridBody }

export type VariantChange = {
  price?: string | null
  reorder_point?: number | null
  barcode?: string | null
  archived?: boolean
  variant_label?: string | null
}

export const saveProduct = (id: string | null, body: ProductBody, branchId: string) =>
  apiJson<{ data: Product }>(id === null ? '/api/products' : `/api/products/${id}`, {
    method: id === null ? 'POST' : 'PATCH',
    body,
    branchId,
  })

export const addVariants = (productId: string, body: NewVariants, branchId: string) =>
  apiJson<{ data: Variant[]; meta: { created: number; skipped: number } }>(`/api/products/${productId}/variants`, {
    body,
    branchId,
  })

export const updateVariant = (id: string, body: VariantChange, branchId: string) =>
  apiJson<{ data: Variant }>(`/api/variants/${id}`, { method: 'PATCH', body, branchId })

export const generateBarcodes = (productId: string, branchId: string) =>
  apiJson<{ data: unknown[]; meta: { generated: number } }>('/api/variants/barcodes', {
    body: { product_id: productId },
    branchId,
  })

export const createBrand = (name: string, branchId: string) =>
  apiJson<{ data: Brand }>('/api/brands', { body: { name }, branchId })

export const listBrands = (signal: AbortSignal) => apiJson<{ data: Brand[] }>('/api/brands', { signal })

export const setProductArchived = (id: string, archived: boolean, branchId: string) =>
  apiJson<{ data: Product }>(`/api/products/${id}/${archived ? 'archive' : 'restore'}`, { method: 'POST', branchId })

/** The variant with exactly this barcode (already normalised), archived ones too; 404 when there is none. */
export const lookupBarcode = (barcode: string, branchId: string | null) =>
  apiJson<{ data: { product: { id: string } } }>(withQuery('/api/variants/lookup', { barcode }), {
    branchId: at(branchId),
  })

export const getVariantStock = (variantId: string, signal: AbortSignal) =>
  apiJson<{ data: BranchHolding[] }>(`/api/variants/${variantId}/stock`, { signal })

export const listMovements = (
  variantId: string,
  query: { branch_id: string; page: string; per_page: string },
  signal: AbortSignal,
) => apiJson<Paged<Movement>>(withQuery(`/api/variants/${variantId}/movements`, query), { signal })
