import type { TFunction } from 'i18next'

/** The key itself when there is no translation, as for an event or field added to the backend later. */
export const label = (t: TFunction, key: string, fallback: string) =>
  t(key as never, { defaultValue: fallback }) as unknown as string

export const eventName = (t: TFunction, event: string) => label(t, `audit.events.${event}`, event)

/** In Cairo time, where the shops are, whatever the computer is set to. Latin digits, as elsewhere in the app. */
export const occurredAt = (iso: string, language: string) =>
  new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    timeZone: 'Africa/Cairo',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso))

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
  if (field === 'branch_ids') return branches.get(text) ?? text
  if (field.startsWith('permissions')) return label(t, `permissions.${text}`, text)
  // The refusal of a failed sign-in.
  if (field === 'code' && /^[a-z]+(_[a-z]+)+$/.test(text)) return label(t, `errors.${text}`, text)
  return text
}
