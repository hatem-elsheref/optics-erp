import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'

import {
  comparePrescriptions,
  correctPrescription,
  getCustomerBrief,
  getPrescription,
  listExaminers,
  listPrescriptions,
  recordPrescription,
  uploadPending,
  type PrescriptionInput,
} from './api'

const examiners = queryKeys.branchDomain('examiners')

/** The customer page's own key: the same answer, read for the header, the age and the latest prescription. */
export const useCustomerBrief = (id: string | undefined) =>
  useQuery({
    queryKey: queryKeys.customers.detail(id ?? ''),
    queryFn: async ({ signal }) => (await getCustomerBrief(id!, signal)).data,
    enabled: Boolean(id),
  })

export const usePrescription = (id: string) =>
  useQuery({
    queryKey: queryKeys.prescriptions.detail(id),
    queryFn: async ({ signal }) => (await getPrescription(id, signal)).data,
    enabled: id !== '',
  })

/** A customer's history, newest exam first, one page of 10. */
export const usePrescriptionHistory = (customerId: string, page: number) =>
  useQuery({
    queryKey: queryKeys.prescriptions.list({ paged: true, customer: customerId, page }),
    queryFn: ({ signal }) => listPrescriptions(customerId, page, signal),
    placeholderData: keepPreviousData,
  })

/** Two of one customer's side by side; off until both are chosen. */
export const useCompare = (pair: readonly [string, string] | null) =>
  useQuery({
    queryKey: queryKeys.prescriptions.list({ compare: pair }),
    queryFn: async ({ signal }) => (await comparePrescriptions(pair![0], pair![1], signal)).data,
    enabled: pair !== null,
  })

/** Who may be named examiner in the branch read when the form rendered. */
export const useExaminers = (branchId: string | null, enabled: boolean) =>
  useQuery({
    queryKey: examiners.list(branchId ?? ''),
    queryFn: async ({ signal }) => (await listExaminers(branchId!, signal)).data,
    enabled: enabled && branchId !== null,
  })

export type SaveVariables = {
  customerId: string
  /** Set for a correction: the prescription it replaces. */
  correctsId: string | null
  input: PrescriptionInput
  branchId: string
}

/**
 * Records a prescription, or a correction of `correctsId`. Afterwards the history, the customer (latest card, next exam),
 * the files and the trail are stale; not awaited. The form shows the failure itself.
 */
export function useSavePrescription(onError: (error: Error) => void) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ customerId, correctsId, input, branchId }: SaveVariables) =>
      correctsId ? correctPrescription(correctsId, input, branchId) : recordPrescription(customerId, input, branchId),
    meta: { done: 'prescriptions.form.saved', handlesError: true },
    onSuccess: () => {
      for (const key of [
        queryKeys.prescriptions.all(),
        queryKeys.customers.all(),
        queryKeys.attachments.all(),
        queryKeys.auditEvents.all(),
      ]) {
        void client.invalidateQueries({ queryKey: key })
      }
    },
    onError,
  })
}

/** A photo for the form, uploaded before saving. The drop zone says what went wrong. */
export const useUploadPending = (onError: (error: Error, file: File) => void) =>
  useMutation({
    mutationFn: ({ customerId, file, branchId }: { customerId: string; file: File; branchId: string }) =>
      uploadPending(customerId, file, branchId),
    meta: { handlesError: true },
    onError: (error, { file }) => onError(error, file),
  })
