/** Reads are tenant-wide; recording, correcting, uploading and the examiner list take the `branchId` (X-Branch-Id). */
import { apiJson, apiUpload } from '@/api/http'
import { withQuery, type Paged } from '@/lib/paging'

import type { Eye, Kind, Purpose } from './schema'

/** Backend `LineResource`: optical values are fixed-decimal strings (`"-2.25"`), null when not given. */
export type Line = {
  id: string
  eye: Eye
  kind: Kind
  sph: string | null
  cyl: string | null
  axis: number | null
  add: string | null
  prism: string | null
  prism_base: string | null
  va: string | null
  pd: string | null
  height: string | null
  bc: string | null
  dia: string | null
  brand: string | null
}

type Named = { id: string; name: string }

/** What the history and the full record share (`PrescriptionListResource`). */
type Common = {
  id: string
  number: string
  customer_id: string
  branch: { id: string; code: string; name: string }
  source: 'in_shop' | 'external'
  examiner: Named | null
  doctor_name: string | null
  clinic_name: string | null
  issued_on: string | null
  examined_on: string
  purpose: Purpose[]
  recall_months: number
  pd_binocular: string | null
  notes: string | null
  corrects_id: string | null
  lines: Line[]
  created_at: string | null
}

/** A prescription in the history and in compare. */
export type PrescriptionItem = Common & { corrected_by: string | null; attachments_count: number }

export type PendingAttachment = { id: string; original_name: string; mime: string; size: number }

/** `GET /api/prescriptions/{id}`: the whole record. */
export type Prescription = Common & {
  customer: { id: string; code: string; name: string }
  recorded_by: Named
  corrected_by: { id: string; number: string } | null
  /** The prescription this one corrects. */
  corrects: { id: string; number: string } | null
  attachments: PendingAttachment[]
}

/** What this feature reads of `GET /api/customers/{id}` (the form's header, the card's age, the delta baseline). */
export type CustomerBrief = {
  id: string
  code: string
  name: string
  birth_date: string | null
  age: number | null
  birth_date_estimated: boolean
  archived_at: string | null
  latest_prescription: {
    id: string
    number: string
    examined_on: string
    source: 'in_shop' | 'external'
    pd_binocular: string | null
    lines: Line[]
  } | null
}

export type LineInput = { eye: Eye; kind: Kind } & Partial<
  Record<Exclude<keyof Line, 'id' | 'eye' | 'kind' | 'axis'>, string>
> & {
    axis?: number
  }

/** What record and correct take. Values are exact text; the other source's fields are left out. */
export type PrescriptionInput = {
  source: 'in_shop' | 'external'
  examiner_id?: string
  doctor_name?: string
  clinic_name?: string | null
  issued_on?: string | null
  examined_on: string | null
  purpose: Purpose[]
  recall_months: number | null
  pd_binocular: string | null
  notes: string | null
  lines: LineInput[]
  attachment_ids: string[]
}

/** `GET /api/prescriptions/compare`: per eye and kind, how each value moved from `a` to `b` (null when one is missing). */
export type Compared = {
  a: PrescriptionItem
  b: PrescriptionItem
  deltas: Record<Eye, Record<Kind, { sph: string | null; cyl: string | null; axis: string | null; add: string | null }>>
}

export const getCustomerBrief = (id: string, signal: AbortSignal) =>
  apiJson<{ data: CustomerBrief }>(`/api/customers/${id}`, { signal })

export const getPrescription = (id: string, signal: AbortSignal) =>
  apiJson<{ data: Prescription }>(`/api/prescriptions/${id}`, { signal })

export const listPrescriptions = (customerId: string, page: number, signal: AbortSignal) =>
  apiJson<Paged<PrescriptionItem>>(withQuery(`/api/customers/${customerId}/prescriptions`, { page, per_page: 10 }), {
    signal,
  })

export const comparePrescriptions = (a: string, b: string, signal: AbortSignal) =>
  apiJson<{ data: Compared }>(withQuery('/api/prescriptions/compare', { a, b }), { signal })

/** Who may be named examiner in this branch. */
export const listExaminers = (branchId: string, signal: AbortSignal) =>
  apiJson<{ data: Named[] }>('/api/examiners', { branchId, signal })

export const recordPrescription = (customerId: string, input: PrescriptionInput, branchId: string) =>
  apiJson<{ data: Prescription }>(`/api/customers/${customerId}/prescriptions`, {
    method: 'POST',
    body: input,
    branchId,
  })

export const correctPrescription = (originalId: string, input: PrescriptionInput, branchId: string) =>
  apiJson<{ data: Prescription }>(`/api/prescriptions/${originalId}/correct`, { method: 'POST', body: input, branchId })

/** A photo sent from the form before saving: linked when the prescription is saved (`attachment_ids`). */
export function uploadPending(customerId: string, file: File, branchId: string) {
  const form = new FormData()
  form.append('file', file)
  form.append('pending', '1')
  return apiUpload<{ data: PendingAttachment }>(`/api/customers/${customerId}/attachments`, form, { branchId })
}
