/** The trail is tenant-wide: no request here takes a `branchId` header; `branch_id` is a filter. */
import { apiJson } from '@/api/http'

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
}

/** `from` and `to` are bare dates, which the server reads as Cairo days. Empty means not filtered. */
export type AuditFilters = { branch_id: string; actor_id: string; event: string; from: string; to: string }

export type AuditPage = { data: AuditEvent[]; meta: { next_cursor: string | null } }

export const listAuditEvents = (filters: Partial<AuditFilters>, cursor: string | null, signal: AbortSignal) => {
  const query = new URLSearchParams(filters)
  if (cursor) query.set('cursor', cursor)
  const text = query.toString()
  return apiJson<AuditPage>(`/api/audit-events${text ? `?${text}` : ''}`, { signal })
}
