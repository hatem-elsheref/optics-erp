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

/** Where a new prescription for this customer is recorded (the prescription form's route). */
export const newPrescriptionPath = (customer: { id: string }) => `/customers/${customer.id}/prescriptions/new`

/** A `wa.me` chat, only for a checked mobile whose owner agreed to WhatsApp. */
export const whatsappLink = (customer: {
  mobile: string | null
  mobile_verified: boolean
  whatsapp_opt_in: boolean
}) =>
  customer.mobile && customer.mobile_verified && customer.whatsapp_opt_in
    ? `https://wa.me/${customer.mobile.replace(/\D/g, '')}`
    : null

/** "1.2 MB" / "340 KB", with Latin digits. */
export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}
