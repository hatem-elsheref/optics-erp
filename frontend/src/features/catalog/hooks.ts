import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { queryKeys } from '@/api/queryKeys'
import i18n from '@/i18n'
import { brandsKey, type Brand } from '@/lib/brands'
import { useActiveBranch } from '@/lib/useActiveBranch'

import {
  addVariants,
  createBrand,
  generateBarcodes,
  getProduct,
  getVariantStock,
  listMovements,
  listProducts,
  saveProduct,
  setProductArchived,
  updateBrandKinds,
  updateVariant,
  type NewVariants,
  type ProductKind,
  type ProductBody,
  type ProductQuery,
  type VariantChange,
} from './api'

/** Everything that changes with the branch's stock: invalidated by stock writes (`stock.all(branchId)`). */
const stock = queryKeys.branchDomain('stock')

/** After any write to a product or its variants: the catalog, and what every branch's stock screens show of it. */
export function invalidateProducts(client: QueryClient) {
  void client.invalidateQueries({ queryKey: queryKeys.catalog.all() })
  void client.invalidateQueries({ predicate: queryKeys.inEveryBranch('stock') })
  // Home's low-stock counts: a reorder point or an archive changes them.
  void client.invalidateQueries({ queryKey: queryKeys.dashboard() })
}

/** One page of products, with the active branch's quantity on each row. */
export function useProducts(query: ProductQuery) {
  const branchId = useActiveBranch()
  return useQuery({
    queryKey: stock.list(branchId ?? '', { products: true, ...query }),
    queryFn: ({ signal }) => listProducts(query, branchId, signal),
    placeholderData: keepPreviousData,
  })
}

/** A product with what the active branch holds of each variant. */
export function useProduct(id: string) {
  const branchId = useActiveBranch()
  return useQuery({
    queryKey: stock.detail(branchId ?? '', id),
    queryFn: async ({ signal }) => (await getProduct(id, branchId, signal)).data,
    enabled: id !== '',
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
      invalidateProducts(client)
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

/** A new brand with its kinds; every brand list is asked again. The caller puts the errors on its form. */
export function useCreateBrand() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ name, kinds, branchId }: { name: string; kinds: ProductKind[]; branchId: string }) =>
      (await createBrand({ name, kinds }, branchId)).data,
    meta: { handlesError: true },
    onSuccess: (brand) => {
      // In the lists it belongs to at once, so a picker can show it chosen before they are read again.
      for (const key of [brandsKey(), ...brand.kinds.map((kind) => brandsKey(kind))]) {
        client.setQueryData<Brand[]>(key, (brands) => (brands ? [...brands, brand] : brands))
      }
      void client.invalidateQueries({ queryKey: brandsKey() })
    },
  })
}

/** A brand's kinds, all of them, replacing those it had. */
export function useUpdateBrandKinds() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, kinds, branchId }: { id: string; kinds: ProductKind[]; branchId: string }) =>
      (await updateBrandKinds(id, kinds, branchId)).data,
    meta: { handlesError: true },
    onSuccess: () => client.invalidateQueries({ queryKey: brandsKey() }),
  })
}

/** Price, reorder point, barcode, archived. With `handlesError` the caller puts the errors on its form. */
export function useUpdateVariant({ handlesError = false } = {}) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, change, branchId }: { id: string; change: VariantChange; branchId: string }) =>
      updateVariant(id, change, branchId),
    meta: { done: 'common.saved', handlesError },
    onSuccess: () => invalidateProducts(client),
  })
}

export function useGenerateBarcodes() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ productId, branchId }: { productId: string; branchId: string }) =>
      generateBarcodes(productId, branchId),
    onSuccess: ({ meta }) => {
      invalidateProducts(client)
      toast.success(i18n.t('catalog.variants.generated', { n: meta.generated }))
    },
  })
}

export type SavePlan = {
  /** Null to create it. */
  id: string | null
  body: ProductBody
  variants: NewVariants | null
  /** For each variant sent, its row on the form: where its errors go. */
  rows: number[]
  /** A solution's or accessory's size, to put on its one variant; undefined to leave it. */
  sizeLabel?: string | null
  branchId: string
  /** The product is in: a later step that fails must not add it again. */
  onSaved: (id: string) => void
}

/** Which of the requests a save is made of failed. */
export class SaveFailure {
  readonly stage: 'product' | 'variants' | 'label'
  readonly error: unknown

  constructor(stage: SaveFailure['stage'], error: unknown) {
    this.stage = stage
    this.error = error
  }
}

/** The product, then its new variants or its size. The caller puts the errors on its form. */
export function useSaveProduct(onError: (failure: SaveFailure, plan: SavePlan) => void) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (plan: SavePlan) => {
      let stage: SaveFailure['stage'] = 'product'
      try {
        const product = (await saveProduct(plan.id, plan.body, plan.branchId)).data
        plan.onSaved(product.id)
        let added: { created: number; skipped: number } | null = null
        if (plan.variants) {
          stage = 'variants'
          added = (await addVariants(product.id, plan.variants, plan.branchId)).meta
        }
        const only = product.variants[0]
        if (plan.sizeLabel !== undefined && only) {
          stage = 'label'
          await updateVariant(only.id, { variant_label: plan.sizeLabel }, plan.branchId)
        }
        return { id: product.id, added }
      } catch (error) {
        throw new SaveFailure(stage, error)
      }
    },
    meta: { handlesError: true },
    onSuccess: ({ added }) =>
      toast.success(added ? i18n.t('catalog.form.savedVariants', added) : i18n.t('common.saved')),
    // Failed or not: the product may be in.
    onSettled: () => invalidateProducts(client),
    onError: (failure, plan) => onError(failure as unknown as SaveFailure, plan),
  })
}
