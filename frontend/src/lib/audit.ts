/**
 * The shop's activity trail, read by the audit screen and by the shell's alerts bell. Tenant-wide: no request here
 * takes a `branchId` header; `branch_id` is a filter.
 */
import type { TFunction } from 'i18next'

import { apiJson } from '@/api/http'

import { withQuery, type Paged } from './paging'

/** Backend `AuditEventResource`, the parts shown. */
export type AuditEvent = {
  id: string
  occurred_at: string
  actor_name: string | null
  branch_id: string | null
  event: string
  subject_label: string | null
  data: Record<string, unknown>
  reason: string | null
  actor_id?: string | null
  subject_type?: string | null
  subject_id?: string | null
  ip?: string | null
  device?: string | null
}

/** `from` and `to` are bare dates, which the server reads as Cairo days. Empty means not filtered. */
export type AuditFilters = { branch_id: string; actor_id: string; event: string; from: string; to: string }

export type AuditPage = Paged<AuditEvent>

/** What else the trail can be asked by: one record's history (`subject_type=user&subject_id=…`). */
export type AuditSubject = { subject_type: string; subject_id: string }

export const listAuditEvents = (
  filters: Partial<AuditFilters & AuditSubject> & { page?: string | number; per_page?: string | number },
  signal: AbortSignal,
) => apiJson<AuditPage>(withQuery('/api/audit-events', filters), { signal })

/** The key itself when there is no translation, as for an event or field added to the backend later. */
export const label = (t: TFunction, key: string, fallback: string) =>
  t(key as never, { defaultValue: fallback }) as unknown as string

export const eventName = (t: TFunction, event: string) => label(t, `audit.events.${event}`, event)
