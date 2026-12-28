/** The customer page's family, attachment and activity requests. Writes take the `branchId` read when the page rendered. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { queryKeys } from '@/api/queryKeys'
import i18n from '@/i18n'
import { listAuditEvents } from '@/lib/audit'

import {
  attachFamilyMember,
  listAttachments,
  removeAttachment,
  removeFamilyMember,
  updateFamily,
  uploadAttachment,
  type Relationship,
} from './api'

/** A family write touches several customers: every customer page and list, and the trail. Not awaited. */
function useFamilyRefresh() {
  const client = useQueryClient()
  return () => {
    void client.invalidateQueries({ queryKey: queryKeys.customers.all() })
    void client.invalidateQueries({ queryKey: queryKeys.auditEvents.all() })
  }
}

export type AttachInput = {
  customerId: string
  memberId: string
  relationship: Relationship
  move?: boolean
  branchId: string
}

/** An existing customer into this customer's family. The dialog shows the failure itself (`already_in_family`). */
export function useAttachFamilyMember(onError: (error: Error) => void) {
  const refresh = useFamilyRefresh()
  return useMutation({
    mutationFn: ({ customerId, memberId, relationship, move, branchId }: AttachInput) =>
      attachFamilyMember(customerId, { customer_id: memberId, relationship, ...(move ? { move } : {}) }, branchId),
    meta: { done: 'common.saved', handlesError: true },
    onSuccess: refresh,
    onError,
  })
}

/** Make another member holder. Refusals (`holder_needs_phone`, `holder_archived`) toast by themselves. */
export function useMakeHolder() {
  const refresh = useFamilyRefresh()
  return useMutation({
    mutationFn: ({ familyId, holderId, branchId }: { familyId: string; holderId: string; branchId: string }) =>
      updateFamily(familyId, { holder_id: holderId }, branchId),
    meta: { done: 'customers.members.holderChanged' },
    onSuccess: refresh,
  })
}

/** Name the family; empty goes back to the holder's name. */
export function useRenameFamily(onError: (error: Error) => void) {
  const refresh = useFamilyRefresh()
  return useMutation({
    mutationFn: ({ familyId, name, branchId }: { familyId: string; name: string | null; branchId: string }) =>
      updateFamily(familyId, { name }, branchId),
    meta: { done: 'customers.members.renamed', handlesError: true },
    onSuccess: refresh,
    onError,
  })
}

/** Take a member out. Refusals (`holder_change_required`, `member_needs_mobile`) toast by themselves. */
export function useRemoveFamilyMember() {
  const refresh = useFamilyRefresh()
  return useMutation({
    mutationFn: ({ familyId, memberId, branchId }: { familyId: string; memberId: string; branchId: string }) =>
      removeFamilyMember(familyId, memberId, branchId),
    meta: { done: 'customers.members.removed' },
    onSuccess: refresh,
  })
}

export const useAttachments = (customerId: string, page: number) =>
  useQuery({
    queryKey: queryKeys.attachments.list({ paged: true, customer: customerId, page }),
    queryFn: ({ signal }) => listAttachments(customerId, page, signal),
    placeholderData: keepPreviousData,
  })

function useAttachmentRefresh() {
  const client = useQueryClient()
  return () => {
    void client.invalidateQueries({ queryKey: queryKeys.attachments.all() })
    void client.invalidateQueries({ queryKey: queryKeys.auditEvents.all() })
  }
}

/**
 * One file a call, several at once: each says it was uploaded (here, not per `mutate` call, which only the last one
 * hears). The panel says what went wrong (a too-big file reads better than the server's kilobytes).
 */
export function useUploadAttachment(onError: (error: Error, file: File) => void) {
  const refresh = useAttachmentRefresh()
  return useMutation({
    mutationFn: ({ customerId, file, branchId }: { customerId: string; file: File; branchId: string }) =>
      uploadAttachment(customerId, file, branchId),
    meta: { handlesError: true },
    onSuccess: (_data, { file }) => {
      refresh()
      toast.success(i18n.t('customers.attachments.uploaded', { name: file.name }))
    },
    onError: (error, { file }) => onError(error, file),
  })
}

/** Removes softly once confirmed; a failure toasts by itself. */
export function useRemoveAttachment() {
  const refresh = useAttachmentRefresh()
  return useMutation({
    mutationFn: ({ id, branchId }: { id: string; name: string; branchId: string }) => removeAttachment(id, branchId),
    onSuccess: (_data, { name }) => {
      refresh()
      toast.success(i18n.t('customers.attachments.removed', { name }))
    },
  })
}

/** What was done to this customer and their prescriptions, files and family, newest first. Needs `audit.view`. */
export const useCustomerActivity = (customerId: string, page: number) => {
  const query = { subject_type: 'customer', subject_id: customerId, page: String(page), per_page: '10' }
  return useQuery({
    queryKey: queryKeys.auditEvents.list({ paged: true, ...query }),
    queryFn: ({ signal }) => listAuditEvents(query, signal),
    refetchOnMount: 'always',
    placeholderData: keepPreviousData,
  })
}
