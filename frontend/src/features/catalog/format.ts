import { withMinus } from '@/lib/optical'

import type { ProductKind, Variant } from './api'

export const productPath = (product: { id: string }) => `/products/${product.id}`

export const isLens = (kind: ProductKind) => kind === 'spectacle_lens' || kind === 'contact_lens'

/** A variant's label (real minus signs on a lens's powers), else `fallback` for a default variant. */
export function variantName(variant: Pick<Variant, 'label'>, kind: ProductKind, fallback: string): string {
  if (!variant.label) return fallback
  return isLens(kind) ? withMinus(variant.label) : variant.label
}
