/**
 * Money as the backend keeps it: decimal text ("1250.00"), never JS floats. Sums are done on whole piasters (BigInt),
 * and figures are written with Latin digits in both languages (tabular through the page's CSS).
 */
import { MINUS } from './optical'

const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?$/

/** Whole piasters, a third place and beyond rounded half up (away from zero). Null when not decimal text. */
function toPiasters(value: string): bigint | null {
  const match = DECIMAL.exec(value)
  if (!match) return null
  const [, sign, whole = '0', fraction = ''] = match
  const units = BigInt(whole) * 100n + BigInt(fraction.slice(0, 2).padEnd(2, '0'))
  const rounded = (fraction[2] ?? '0') >= '5' ? units + 1n : units
  return sign ? -rounded : rounded
}

function fromPiasters(units: bigint): string {
  const digits = String(units < 0n ? -units : units).padStart(3, '0')
  return `${units < 0n ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`
}

/** "1,250.00", "−5.50"; text that is not a number stays as it is. Arabic digits are never used. */
export function formatMoney(value: string, _language?: string): string {
  const units = toPiasters(value)
  if (units === null) return value
  const [whole = '0', fraction] = fromPiasters(units < 0n ? -units : units).split('.')
  return `${units < 0n ? MINUS : ''}${whole.replace(/\B(?=(\d{3})+$)/g, ',')}.${fraction}`
}

/** `a + b` as fixed two-place text; null when either is not a number. */
export function addMoney(a: string, b: string): string | null {
  const left = toPiasters(a)
  const right = toPiasters(b)
  return left === null || right === null ? null : fromPiasters(left + right)
}

/** `value × quantity` (a whole number) as fixed two-place text; null when not a number. */
export function mulMoney(value: string, quantity: number): string | null {
  const units = toPiasters(value)
  return units === null || !Number.isSafeInteger(quantity) ? null : fromPiasters(units * BigInt(quantity))
}
