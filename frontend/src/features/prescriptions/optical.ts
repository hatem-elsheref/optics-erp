/**
 * Optical values as the backend keeps them: fixed-decimal text ("-2.25"), never JS floats. Arithmetic is done on whole
 * units of the last decimal place (hundredths for diopters), so −0.25 + 0.25 is exactly "0.00".
 */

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

const MINUS = '\u2212'
const NUMBER = /^[+-]?\d+(\.\d+)?$/

/** Places after the point in decimal text ("0.25" → 2, "90" → 0). */
const placesOf = (text: string) => text.split('.')[1]?.length ?? 0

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
  return negative ? -units : units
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

/** A change: "+0.25", "−1.00", "0.00". */
export function formatChange(value: string): string {
  const units = toUnits(value, placesOf(value))
  if (units === null || units === 0) return value.replace(/^[+-]/, '')
  return units > 0 ? `+${value.replace(/^\+/, '')}` : `${MINUS}${value.slice(1)}`
}

/** A value with its sign as the field shows it ("+1.50" for diopters), else as it is; empty when not given. */
export function displayValue(field: OpticalField, value: string | null): string {
  if (value === null) return ''
  if (field === 'axis') return `${value}°`
  return FIELDS[field].signed ? formatDiopter(value) : value
}

/** `value` moved one `size` up or down, with the step's places ("" counts as 0). Text without a plus. */
export function step(value: string, dir: 1 | -1, size: number): string {
  const places = placesOf(String(size))
  const current = value.trim() === '' ? 0 : toUnits(value.trim(), places)
  const by = Math.round(size * 10 ** places)
  return fromUnits((current ?? 0) + dir * by, places)
}

/** How `b` differs from `a` (b − a), with the larger number of places; null when either is missing. */
export function delta(a: string | null, b: string | null): string | null {
  if (a === null || b === null || a === '' || b === '') return null
  const places = Math.max(placesOf(a), placesOf(b))
  const from = toUnits(a, places)
  const to = toUnits(b, places)
  return from === null || to === null ? null : fromUnits(to - from, places)
}

/** The shortest signed turn between two axes, in (−90, 90]. */
export function axisTurn(from: number | null, to: number | null): number | null {
  if (from === null || to === null) return null
  const turn = (((to - from) % 180) + 180) % 180
  return turn > 90 ? turn - 180 : turn
}

type Cylinder = { sph: string | null; cyl: string | null; axis: number | null }

/** The same lens written in the other cylinder sign (SPH+CYL, −CYL, AXIS±90). Display only; never stored. */
export function transpose<Line extends Cylinder>(line: Line): Line {
  if (line.sph === null || line.cyl === null || line.axis === null) return line
  const sum = delta(line.cyl.startsWith('-') ? line.cyl.slice(1) : `-${line.cyl}`, line.sph)
  return {
    ...line,
    sph: sum,
    cyl: fromUnits(-(toUnits(line.cyl, placesOf(line.cyl)) ?? 0), placesOf(line.cyl)),
    axis: line.axis > 90 ? line.axis - 90 : line.axis + 90,
  }
}

/** Arabic-Indic digits, the real minus and the comma decimal, as ASCII. */
function asAscii(text: string): string {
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

/** A bare date plus whole months, the last day of a shorter month when the day does not exist (as the server). */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const target = new Date(Date.UTC(year, month - 1 + months, 1))
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(day, last))
  return target.toISOString().slice(0, 10)
}

/** Whole years from a bare birth date to a bare date (the birthday counts on its day), as the server counts age. */
export function ageOn(birthDate: string, date: string): number {
  const [birthYear, birthMonth, birthDay] = birthDate.split('-').map(Number) as [number, number, number]
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const before = month < birthMonth || (month === birthMonth && day < birthDay)
  return year - birthYear - (before ? 1 : 0)
}

/** "2 نوفمبر 2027" / "2 November 2027": a bare date with its year, Latin digits. */
export const fullDate = (language: string, date: string) =>
  new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${date}T00:00:00Z`))
