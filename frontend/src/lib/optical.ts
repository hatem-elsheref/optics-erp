/**
 * Optical and other decimal values as the backend keeps them: fixed-decimal text ("-2.25"), never JS floats.
 * Arithmetic is done on whole units of the last decimal place. Shared by prescriptions and the catalog.
 */
export const MINUS = '\u2212'
const NUMBER = /^[+-]?\d+(\.\d+)?$/

/** Places after the point in decimal text ("0.25" → 2, "90" → 0). */
export const placesOf = (text: string) => text.split('.')[1]?.length ?? 0

/**
 * Decimal text as a whole number of 10^-places units, or null when it is not a number. More places than asked are kept
 * only when they are zeros ("2.250" at 2 places); otherwise null.
 */
export function toUnits(text: string, places: number): number | null {
  if (!NUMBER.test(text)) return null
  const negative = text.startsWith('-')
  const [whole = '0', fraction = ''] = text.replace(/^[+-]/, '').split('.')
  if (fraction.length > places && /[1-9]/.test(fraction.slice(places))) return null
  const units = Number(whole) * 10 ** places + Number(fraction.slice(0, places).padEnd(places, '0') || '0')
  return negative && units !== 0 ? -units : units
}

/** Whole units back to decimal text with `places`; never "-0.00". */
export function fromUnits(units: number, places: number): string {
  const sign = units < 0 ? '-' : ''
  const digits = String(Math.abs(units)).padStart(places + 1, '0')
  return places === 0 ? `${sign}${digits}` : `${sign}${digits.slice(0, -places)}.${digits.slice(-places)}`
}

/** "+1.50", "−2.25" (a real minus), "PL" for plano; empty when not given (a dash would read as a minus). */
export function formatDiopter(value: string | null): string {
  if (value === null || value === '') return ''
  const units = toUnits(value, placesOf(value))
  if (units === null) return value
  if (units === 0) return 'PL'
  return units > 0 ? `+${value.replace(/^\+/, '')}` : `${MINUS}${value.slice(1)}`
}

/** A lens's label as the server writes it ("-2.00 / -0.50 × 90") with real minus signs. */
export const withMinus = (label: string) => label.replace(/(^|\s)-(?=\d)/g, `$1${MINUS}`)

/** A whole number with its sign: "+3", "−2" (a real minus), "0". */
export const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `${MINUS}${-value}` : '0')
