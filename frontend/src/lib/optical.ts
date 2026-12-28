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

/** Spec §7.4: range, step and places of each value. `signed` values show "+" (diopters). */
export const FIELDS = {
  sph: { min: '-30.00', max: '30.00', step: '0.25', places: 2, signed: true },
  cyl: { min: '-10.00', max: '10.00', step: '0.25', places: 2, signed: true },
  axis: { min: '1', max: '180', step: '1', places: 0, signed: false },
  add: { min: '0.50', max: '4.00', step: '0.25', places: 2, signed: true },
  prism: { min: '0.25', max: '10.00', step: '0.25', places: 2, signed: false },
  pd: { min: '20.0', max: '40.0', step: '0.5', places: 1, signed: false },
  pd_binocular: { min: '40.0', max: '80.0', step: '0.5', places: 1, signed: false },
  height: { min: '10.0', max: '40.0', step: '0.5', places: 1, signed: false },
  bc: { min: '7.00', max: '10.00', step: '0.05', places: 2, signed: false },
  dia: { min: '12.0', max: '16.0', step: '0.1', places: 1, signed: false },
} as const

export type OpticalField = keyof typeof FIELDS

/** Arabic-Indic digits, the real minus and the comma decimal, as ASCII. */
export function asAscii(text: string): string {
  return text
    .trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u2212\u2013]/g, '-')
    .replace(/[,٫]/g, '.')
}

/**
 * What was typed, written to the field's places ("-2.5" → "-2.50", "2" → "+2.00", "pl" → "0.00"). Text that is not a
 * number, or off the field's places ("-2.333"), stays as typed for the schema to refuse.
 */
export function normalize(field: OpticalField, typed: string): string {
  const text = asAscii(typed)
  if (text === '') return ''
  if (/^pl(ano)?$/i.test(text)) return fromUnits(0, FIELDS[field].places)
  const { places, signed } = FIELDS[field]
  const units = toUnits(text, places)
  if (units === null) return text
  const written = fromUnits(units, places)
  return signed && units > 0 ? `+${written}` : written
}

/** What is sent: the text without a leading plus, or null for nothing. */
export function canonical(value: string): string | null {
  const text = value.trim()
  return text === '' ? null : text.replace(/^\+/, '')
}

/** What is sent for what was typed: written to the field's places, without a plus ("٢٫٢٥" → "2.25"); null for nothing. */
export const exact = (field: OpticalField, typed: string): string | null => canonical(normalize(field, typed))

/** Typed text that is a number on the field's step ("" is not). */
export function onStep(field: OpticalField, typed: string): boolean {
  const { places, step: size } = FIELDS[field]
  const units = toUnits(normalize(field, typed), places)
  return units !== null && units % toUnits(size, places)! === 0
}
