/**
 * What the catalog and the stock screens both know of products and variants: kinds, names, and finding one variant by
 * barcode or by name (`ScanLineEntry`).
 */
import { useQuery } from '@tanstack/react-query'

import { apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'

import { withMinus } from './optical'
import { withQuery, type Paged } from './paging'

export const KINDS = ['frame', 'sunglasses', 'spectacle_lens', 'contact_lens', 'solution', 'accessory'] as const
export type ProductKind = (typeof KINDS)[number]
export type StockStatus = 'in' | 'low' | 'out'

export const productPath = (product: { id: string }) => `/products/${product.id}`

export const isLens = (kind: ProductKind) => kind === 'spectacle_lens' || kind === 'contact_lens'

/** A variant's label (real minus signs on a lens's powers), else `fallback` for a default variant. */
export function variantName(variant: { label: string | null }, kind: ProductKind, fallback: string): string {
  if (!variant.label) return fallback
  return isLens(kind) ? withMinus(variant.label) : variant.label
}

/** `variantName` for a sentence or an option (a plain string): a label is isolated left to right (U+2066…U+2069). */
export function isolatedName(variant: { label: string | null }, kind: ProductKind, fallback: string): string {
  return variant.label ? `\u2066${variantName(variant, kind, fallback)}\u2069` : fallback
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
  /** The branch's shelf for it (null without one); absent when read without a branch. */
  location_here?: string | null
}

/** A variant with what product it is: `GET /api/variants/lookup`, and what `ScanLineEntry` hands over. */
export type VariantLookup = Variant & {
  product: {
    id: string
    name: string
    kind: ProductKind
    brand: { id: string; name: string } | null
    /** Sent by the variant endpoints; a variant picked from a product's page carries none. */
    archived_at?: string | null
  }
}

/** A product found by name, as much of `ProductListResource` as picking a variant needs. */
export type FoundProduct = {
  id: string
  code: string
  name: string
  kind: ProductKind
  brand: { id: string; name: string } | null
  stock_mode: 'stocked' | 'ordered'
}

/** The variant with exactly this barcode (already normalised), archived ones too; 404 when there is none. */
export const lookupBarcode = (barcode: string, branchId: string | null) =>
  apiJson<{ data: VariantLookup }>(withQuery('/api/variants/lookup', { barcode }), { branchId: branchId ?? undefined })

/** The first matches by name, code or SKU. */
export const useProductSearch = (q: string, branchId: string | null) =>
  useQuery({
    queryKey: queryKeys.branchDomain('stock').list(branchId ?? '', { pick: q }),
    queryFn: async ({ signal }) =>
      (
        await apiJson<Paged<FoundProduct>>(withQuery('/api/products', { q, per_page: 10 }), {
          branchId: branchId ?? undefined,
          signal,
        })
      ).data.filter((product) => product.stock_mode === 'stocked'),
    enabled: q !== '',
  })

/** A found product's variants that can be moved: active ones, and archived ones the branch still holds. */
export async function variantsOf(product: FoundProduct, branchId: string | null): Promise<VariantLookup[]> {
  const { data } = await apiJson<{ data: { variants: Variant[] } }>(`/api/products/${product.id}`, {
    branchId: branchId ?? undefined,
  })
  const { id, name, kind, brand } = product
  return data.variants
    .filter((variant) => !variant.archived_at || (variant.quantity_here ?? 0) > 0)
    .map((variant) => ({ ...variant, product: { id, name, kind, brand } }))
}
