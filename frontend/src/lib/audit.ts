/**
 * The shop's activity trail, read by the audit screen and by the shell's alerts bell. Tenant-wide: no request here
 * takes a `branchId` header; `branch_id` is a filter.
 */
import type { TFunction } from 'i18next'

import { apiJson } from '@/api/http'

import { adjustmentPath, receiptPath, returnPath, supplierPath, transferPath } from './documentPaths'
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

type Subject = Pick<AuditEvent, 'subject_type' | 'subject_id'> & { data?: AuditEvent['data'] }

/**
 * The page of what an event is about, where one exists, and who may open it (any one of the permissions). A payment
 * has no page of its own: it opens its supplier's payments.
 */
const SUBJECT_PAGES: Record<
  string,
  { path: (id: string, data: Record<string, unknown>) => string | null; can: string[] }
> = {
  product: { path: (id) => `/products/${id}`, can: ['products.view'] },
  supplier: { path: (id) => supplierPath({ id }), can: ['suppliers.view'] },
  goods_receipt: { path: (id) => receiptPath({ id }), can: ['suppliers.view', 'purchases.manage'] },
  supplier_return: { path: (id) => returnPath({ id }), can: ['suppliers.view', 'purchases.manage'] },
  supplier_payment: {
    path: (_id, data) =>
      typeof data.supplier_id === 'string' ? `${supplierPath({ id: data.supplier_id })}?tab=payments` : null,
    can: ['suppliers.view'],
  },
  stock_transfer: { path: transferPath, can: ['products.view', 'stock.transfer'] },
  stock_adjustment: { path: adjustmentPath, can: ['products.view'] },
}

/** The page of what an event is about, or null when it has none or the reader may not open it. */
export const subjectPath = (event: Subject, can: (permission: string) => boolean = () => true) => {
  const page =
    event.subject_type && Object.hasOwn(SUBJECT_PAGES, event.subject_type)
      ? SUBJECT_PAGES[event.subject_type]
      : undefined
  if (!page || !event.subject_id || !page.can.some(can)) return null
  return page.path(event.subject_id, event.data ?? {})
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
