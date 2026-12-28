/** Brands: the catalog's, and what its lists and the stock list filter by. */
import { useQuery } from '@tanstack/react-query'

import { apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'

export type Brand = { id: string; name: string }

export const brandsKey = () => queryKeys.catalog.list({ brands: true })

/** Every brand, by name (`GET /api/brands` is not paged). */
export const useAllBrands = () =>
  useQuery({
    queryKey: brandsKey(),
    queryFn: async ({ signal }) => (await apiJson<{ data: Brand[] }>('/api/brands', { signal })).data,
  })
