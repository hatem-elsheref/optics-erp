import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { queryKeys } from '@/api/queryKeys'
import i18n from '@/i18n'

import {
  addNewFamilyMember,
  createCustomer,
  getCustomer,
  listCustomerPage,
  lookupPhone,
  setCustomerArchived,
  updateCustomer,
  type CustomerInput,
  type CustomerQuery,
  type Relationship,
} from './api'

/** One page of customers; the filters and the page are part of the key. */
export const useCustomers = (query: CustomerQuery) =>
  useQuery({
    queryKey: queryKeys.customers.list({ paged: true, ...query }),
    queryFn: ({ signal }) => listCustomerPage(query, signal),
    placeholderData: keepPreviousData,
  })

export const useCustomer = (id: string) =>
  useQuery({
    queryKey: queryKeys.customers.detail(id),
    queryFn: async ({ signal }) => (await getCustomer(id, signal)).data,
    enabled: id !== '',
  })

/** Who already has this number. Empty `phone`: nothing asked. A refused number is simply no match. */
export const usePhoneLookup = (phone: string) =>
  useQuery({
    queryKey: queryKeys.customers.lookup(phone),
    queryFn: async ({ signal }) => (await lookupPhone(phone, signal)).data,
    enabled: phone !== '',
    retry: false,
  })

/** After a write: every customer list and page (a family change touches several customers). Not awaited. */
function useRefresh() {
  const client = useQueryClient()
  return () => void client.invalidateQueries({ queryKey: queryKeys.customers.all() })
}

type Write<Input> = { input: Input; branchId: string }

/** The form shows the failure itself. */
export function useCreateCustomer(onError: (error: Error) => void) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({ input, branchId }: Write<CustomerInput>) => createCustomer(input, branchId),
    meta: { done: 'common.saved', handlesError: true },
    onSuccess: refresh,
    onError,
  })
}

export function useUpdateCustomer(id: string, onError: (error: Error) => void) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({ input, branchId }: Write<Partial<CustomerInput>>) => updateCustomer(id, input, branchId),
    meta: { done: 'common.saved', handlesError: true },
    onSuccess: refresh,
    onError,
  })
}

/** A new customer straight into `holderId`'s family (the duplicate guard's "add as family member"). */
export function useAddNewFamilyMember(onError: (error: Error) => void) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({
      holderId,
      input,
      branchId,
    }: Write<CustomerInput & { relationship: Relationship }> & { holderId: string }) =>
      addNewFamilyMember(holderId, input, branchId),
    meta: { done: 'common.saved', handlesError: true },
    onSuccess: refresh,
    onError,
  })
}

export type ArchiveChange = { id: string; name: string; archived: boolean; branchId: string }

/** Archive and restore. Failures (`holder_change_required`) toast by themselves. */
export function useSetCustomerArchived() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({ id, archived, branchId }: ArchiveChange) => setCustomerArchived(id, archived, branchId),
    onSuccess: (_data, { name, archived }) => {
      refresh()
      toast.success(i18n.t(archived ? 'customers.archivedToast' : 'customers.restoredToast', { name }))
    },
  })
}
