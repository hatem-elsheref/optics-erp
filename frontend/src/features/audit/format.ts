import type { TFunction } from 'i18next'

import { label } from '@/lib/audit'

export { eventName, label, recordedRole, subjectPath, subjectText } from '@/lib/audit'

/** In Cairo time, where the shops are, whatever the computer is set to. Latin digits, as elsewhere in the app. */
export const occurredAt = (iso: string, language: string) =>
  new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    timeZone: 'Africa/Cairo',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso))

/** Recorded fields whose value is a code: where its words are. */
const CODED: Record<string, string> = {
  kind: 'catalog.kinds',
  kinds: 'catalog.kinds',
  stock_mode: 'catalog.stockModes',
  material: 'catalog.materials',
  rim: 'catalog.rims',
  lens_design: 'catalog.lensDesigns',
  coatings: 'catalog.coating',
  replacement: 'catalog.replacements',
  reason: 'audit.values.reason',
  barcode_source: 'audit.values.barcode_source',
  method: 'paymentMethods',
}

/** Recorded fields that hold a branch id, shown as the branch's name (the id when the reader does not know it). */
const BRANCH_FIELDS = new Set(['branch_ids', 'to_branch_id', 'from_branch_id'])

type Names = { t: TFunction; language: string; branches: Map<string, string> }

/** A recorded value in words. */
export function valueText(field: string, value: unknown, names: Names): string {
  const { t, language, branches } = names
  if (value === null || value === undefined || value === '') return '—'
  if (Array.isArray(value)) {
    if (value.length === 0) return '—'
    const items = value.map((item) => valueText(field, item, names))
    return new Intl.ListFormat(language, { type: 'unit' }).format(items)
  }
  if (typeof value === 'object') return JSON.stringify(value)

  const text = String(value)
  if (BRANCH_FIELDS.has(field)) return branches.get(text) ?? text
  if (field.startsWith('permissions')) return label(t, `permissions.${text}`, text)
  // Catalog and stock codes, in the words the screens use. `kind` is a product's or a branch's.
  const group = CODED[field]
  if (group) return label(t, `${group}.${text}`, field === 'kind' ? label(t, `branches.kinds.${text}`, text) : text)
  // The refusal of a failed sign-in.
  if (field === 'code' && /^[a-z]+(_[a-z]+)+$/.test(text)) return label(t, `errors.${text}`, text)
  return text
}
