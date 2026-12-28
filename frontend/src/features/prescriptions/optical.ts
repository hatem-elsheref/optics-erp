/**
 * Optical values as the backend keeps them: fixed-decimal text ("-2.25"), never JS floats. Arithmetic is done on whole
 * units of the last decimal place (hundredths for diopters), so −0.25 + 0.25 is exactly "0.00".
 */
import {
  canonical,
  exact,
  FIELDS,
  formatDiopter,
  fromUnits,
  MINUS,
  normalize,
  onStep,
  placesOf,
  toUnits,
  type OpticalField,
} from '@/lib/optical'

export { canonical, exact, FIELDS, formatDiopter, fromUnits, normalize, onStep, toUnits, type OpticalField }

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
