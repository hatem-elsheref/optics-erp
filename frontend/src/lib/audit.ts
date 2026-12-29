/**
 * The shop's activity trail, read by the audit screen and by the shell's alerts bell. Tenant-wide: no request here
 * takes a `branchId` header; `branch_id` is a filter.
 */
import type { TFunction } from 'i18next'

import { apiJson } from '@/api/http'

import { withQuery, type Paged } from './paging'
import { roleLabel } from './roles'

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

/** The slug the trail kept beside a role's name (`role_slug`, written since starter roles are named per language). */
const slugIn = (data: Record<string, unknown> | null | undefined) =>
  typeof data?.role_slug === 'string' ? data.role_slug : undefined

/** What an event is about, in words: a role event's starter role in the UI language when its slug was kept. */
export function subjectText(event: Pick<AuditEvent, 'event' | 'subject_label' | 'data'>, t: TFunction) {
  if (event.subject_label === null || !event.event.startsWith('role.')) return event.subject_label
  return roleLabel({ slug: slugIn(event.data), name: event.subject_label }, t)
}

/** The page of what an event is about, where one exists (a product's, a supplier's). */
const SUBJECT_PATHS: Record<string, string> = { product: '/products', supplier: '/suppliers' }

export const subjectPath = (event: Pick<AuditEvent, 'subject_type' | 'subject_id'>) => {
  const base = event.subject_type ? SUBJECT_PATHS[event.subject_type] : undefined
  return base && event.subject_id ? `${base}/${event.subject_id}` : null
}

/**
 * A role name recorded in an event's data (`role` of a person, or `name` of a role event), named as `roleLabel`
 * would with the slug recorded beside it, in the same snapshot or at the top of the event.
 */
export function recordedRole(
  name: string,
  column: Record<string, unknown>,
  data: Record<string, unknown>,
  t: TFunction,
) {
  return roleLabel({ slug: slugIn(column) ?? slugIn(data), name }, t)
}
