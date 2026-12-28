import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { queryKeys } from '@/api/queryKeys'
import i18n from '@/i18n'
import { useActiveBranch } from '@/lib/useActiveBranch'

import {
  getProduct,
  getVariantStock,
  listBrands,
  listMovements,
  listProducts,
  listProductStock,
  setProductArchived,
  type Product,
  type ProductQuery,
} from './api'

/** Everything that changes with the branch's stock: invalidated by stock writes (`stock.all(branchId)`). */
const stock = queryKeys.branchDomain('stock')

/** One page of products, with the active branch's quantity on each row. */
export function useProducts(query: ProductQuery) {
  const branchId = useActiveBranch()
  return useQuery({
    queryKey: stock.list(branchId ?? '', { products: true, ...query }),
    queryFn: ({ signal }) => listProducts(query, branchId, signal),
    placeholderData: keepPreviousData,
  })
}

export const useProduct = (id: string) =>
  useQuery({
    queryKey: queryKeys.catalog.detail(id),
    queryFn: async ({ signal }) => (await getProduct(id, signal)).data,
    enabled: id !== '',
  })

export const useBrands = () =>
  useQuery({
    queryKey: queryKeys.catalog.list({ brands: true }),
    queryFn: async ({ signal }) => (await listBrands(signal)).data,
  })

/** The active branch's level of each variant of a product. */
export function useProductStock(product: Pick<Product, 'id' | 'code'>) {
  const branchId = useActiveBranch()
  return useQuery({
    queryKey: stock.list(branchId ?? '', { product: product.id }),
    queryFn: ({ signal }) => listProductStock(product.id, product.code, branchId!, signal),
    enabled: branchId !== null,
  })
}

/** One variant in each branch the person may work in. */
export function useVariantStock(variantId: string) {
  const branchId = useActiveBranch()
  return useQuery({
    queryKey: stock.list(branchId ?? '', { holdings: variantId }),
    queryFn: async ({ signal }) => (await getVariantStock(variantId, signal)).data,
    enabled: variantId !== '',
  })
}

/** A page of one variant's movements in `branchId`. */
export const useVariantMovements = (variantId: string, branchId: string, paging: { page: string; per_page: string }) =>
  useQuery({
    queryKey: stock.list(branchId, { movements: variantId, ...paging }),
    queryFn: ({ signal }) => listMovements(variantId, { branch_id: branchId, ...paging }, signal),
    enabled: variantId !== '' && branchId !== '',
    placeholderData: keepPreviousData,
  })

export type ProductArchiveChange = { id: string; name: string; archived: boolean; branchId: string; undo?: boolean }

/** Archive and restore. Archiving toasts an Undo that restores (once). Failures toast by themselves. */
export function useSetProductArchived() {
  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: ({ id, archived, branchId }: ProductArchiveChange) => setProductArchived(id, archived, branchId),
    onSuccess: (_data, change) => {
      void client.invalidateQueries({ queryKey: queryKeys.catalog.all() })
      void client.invalidateQueries({ queryKey: stock.all(change.branchId) })
      if (!change.archived) {
        toast.success(change.undo ? i18n.t('common.undone') : i18n.t('catalog.restoredToast', { name: change.name }))
        return
      }
      toast.success(i18n.t('catalog.archivedToast', { name: change.name }), {
        duration: 8000,
        action: {
          label: i18n.t('common.undo'),
          onClick: () => mutation.mutate({ ...change, archived: false, undo: true }),
        },
      })
    },
  })
  return mutation
}
