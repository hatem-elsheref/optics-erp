import { cairoToday } from '@/lib/time'

/** "10 Jan 2026" / "10 يناير 2026" for a bare date, with Latin digits. */
export const shortDate = (date: string, language: string) =>
  new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${date}T00:00:00Z`))

/** Due before today, on Cairo's calendar (the server's `due=overdue`). */
export const isOverdue = (due: string | null, today = cairoToday()) => due !== null && due < today

/** Typed search that is a phone number rather than a name: pre-fills the mobile. */
export const looksLikePhone = (text: string) => /^\+?[\d\s\-()٠-٩]+$/.test(text) && digitCount(text) >= 4

/** Digits typed, Arabic-Indic ones included. */
export const digitCount = (text: string) => (text.match(/[\d٠-٩]/g) ?? []).length

export const customerPath = (customer: { id: string }) => `/customers/${customer.id}`
