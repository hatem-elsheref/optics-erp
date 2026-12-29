/** Brands: the catalog's, and what its lists and the stock list filter by. */
import { queryOptions, useQuery } from '@tanstack/react-query'

import { apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'
import type { ProductKind } from '@/lib/variants'

/** A product's brand, as a product carries it. */
export type BrandRef = { id: string; name: string }

/** A brand as the brands endpoint gives it: with the product kinds it is for (at least one, in the kinds' order). */
export type Brand = BrandRef & { kinds: ProductKind[] }

/** Every brand's list, or only those for a kind; invalidating `brandsKey()` reaches both. */
export const brandsKey = (kind?: ProductKind) =>
  queryKeys.catalog.list(kind ? { brands: true, kind } : { brands: true })

/** The query of every brand, or of those for a kind: for `useQuery` and for `fetchQuery`. */
export const brandsQuery = (kind?: ProductKind) =>
  queryOptions({
    queryKey: brandsKey(kind),
    queryFn: async ({ signal }) =>
      (await apiJson<{ data: Brand[] }>(kind ? `/api/brands?kind=${kind}` : '/api/brands', { signal })).data,
  })

/** Every brand, by name (`GET /api/brands` is not paged). */
export const useAllBrands = () => useQuery(brandsQuery())

/** The brands for one product kind (a product form's picker); nothing is asked before a kind is chosen. */
export const useBrandsFor = (kind: ProductKind | '') =>
  useQuery({ ...brandsQuery(kind || undefined), enabled: kind !== '' })
