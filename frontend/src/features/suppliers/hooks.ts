import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { queryKeys } from '@/api/queryKeys'
import i18n from '@/i18n'

import {
  createSupplier,
  getSupplier,
  listSupplierPage,
  setOpeningBalance,
  setSupplierArchived,
  updateSupplier,
  type SupplierInput,
  type SupplierQuery,
} from './api'

/** One page of suppliers; the filters and the page are part of the key. */
export const useSuppliers = (query: SupplierQuery) =>
  useQuery({
    queryKey: queryKeys.suppliers.list({ paged: true, ...query }),
    queryFn: ({ signal }) => listSupplierPage(query, signal),
    placeholderData: keepPreviousData,
  })

export const useSupplier = (id: string) =>
  useQuery({
    queryKey: queryKeys.suppliers.detail(id),
    queryFn: async ({ signal }) => (await getSupplier(id, signal)).data,
    enabled: id !== '',
  })

/** After a supplier write: every supplier list, page and account. Not awaited. */
export function useSupplierRefresh() {
  const client = useQueryClient()
  return () => void client.invalidateQueries({ queryKey: queryKeys.suppliers.all() })
}

type Write<Input> = { input: Input; branchId: string }

/** The form shows the failure itself. */
export function useSaveSupplier(id: string | undefined, onError: (error: Error) => void) {
  const refresh = useSupplierRefresh()
  return useMutation({
    mutationFn: ({ input, branchId }: Write<SupplierInput>) =>
      id ? updateSupplier(id, input, branchId) : createSupplier(input, branchId),
    meta: { done: 'common.saved', handlesError: true },
    onSuccess: refresh,
    onError,
  })
}

export type ArchiveChange = { id: string; name: string; archived: boolean; branchId: string; undo?: boolean }

/** Archive and restore. Archiving toasts an Undo that restores (once: the undo offers none). */
export function useSetSupplierArchived() {
  const refresh = useSupplierRefresh()
  const mutation = useMutation({
    mutationFn: ({ id, archived, branchId }: ArchiveChange) => setSupplierArchived(id, archived, branchId),
    onSuccess: (_data, change) => {
      refresh()
      const message = i18n.t(change.archived ? 'suppliers.archivedToast' : 'suppliers.restoredToast', {
        name: change.name,
      })
      if (!change.archived || change.undo) {
        toast.success(change.undo ? i18n.t('common.undone') : message)
        return
      }
      toast.success(message, {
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

/** The dialog shows the failure itself (`opening_already_set` under the amount). */
export function useOpeningBalance(id: string, onError: (error: Error) => void) {
  const refresh = useSupplierRefresh()
  return useMutation({
    mutationFn: ({ input, branchId }: Write<{ amount: string; occurred_on: string }>) =>
      setOpeningBalance(id, input, branchId),
    meta: { done: 'suppliers.opening.saved', handlesError: true },
    onSuccess: refresh,
    onError,
  })
}
