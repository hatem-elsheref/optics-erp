/** The customer page's family, attachment and activity requests. Writes take the `branchId` read when the page rendered. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'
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

/** One file; the panel says what went wrong (a too-big file reads better than the server's kilobytes). */
export function useUploadAttachment(onError: (error: Error, file: File) => void) {
  const refresh = useAttachmentRefresh()
  return useMutation({
    mutationFn: ({ customerId, file, branchId }: { customerId: string; file: File; branchId: string }) =>
      uploadAttachment(customerId, file, branchId),
    meta: { handlesError: true },
    onSuccess: refresh,
    onError: (error, { file }) => onError(error, file),
  })
}

/** Sent once the undo window has passed; a failure toasts by itself and the file shows again. */
export function useRemoveAttachment() {
  const refresh = useAttachmentRefresh()
  return useMutation({
    mutationFn: ({ id, branchId }: { id: string; branchId: string }) => removeAttachment(id, branchId),
    onSettled: refresh,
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
