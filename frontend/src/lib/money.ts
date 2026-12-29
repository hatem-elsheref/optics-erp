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

/**
 * Down to the piaster (toward minus infinity) as fixed two-place text, for a ceiling that must not be passed: a server
 * "at most 16.6666 a unit" shown as 16.67 would be refused again. Null when not decimal text.
 */
export function floorMoney(value: string): string | null {
  const match = DECIMAL.exec(value)
  if (!match) return null
  const [, sign, whole = '0', fraction = ''] = match
  const units = BigInt(whole) * 100n + BigInt(fraction.slice(0, 2).padEnd(2, '0'))
  const cut = /[1-9]/.test(fraction.slice(2))
  return fromPiasters(sign ? -(units + (cut ? 1n : 0n)) : units)
}

/** "1,250.00", "−5.50"; text that is not a number stays as it is. Arabic digits are never used. */
export function formatMoney(value: string, _language?: string): string {
  const units = toPiasters(value)
  if (units === null) return value
  const [whole = '0', fraction] = fromPiasters(units < 0n ? -units : units).split('.')
  return `${units < 0n ? MINUS : ''}${whole.replace(/\B(?=(\d{3})+$)/g, ',')}.${fraction}`
}

/**
 * `a` against `b` on whole piasters (a third place rounded half up, as everywhere here): −1, 0 or 1. Null when either
 * is not decimal text, so a caller decides what a broken figure means instead of getting a guess.
 */
export function compareMoney(a: string, b: string): -1 | 0 | 1 | null {
  const left = toPiasters(a)
  const right = toPiasters(b)
  if (left === null || right === null) return null
  return left === right ? 0 : left < right ? -1 : 1
}

/** `a + b` as fixed two-place text; null when either is not a number. */
export function addMoney(a: string, b: string): string | null {
  const left = toPiasters(a)
  const right = toPiasters(b)
  return left === null || right === null ? null : fromPiasters(left + right)
}

/** `a − b` as fixed two-place text; null when either is not a number. */
export function subMoney(a: string, b: string): string | null {
  const left = toPiasters(a)
  const right = toPiasters(b)
  return left === null || right === null ? null : fromPiasters(left - right)
}

/**
 * `value × quantity` (a whole number) as fixed two-place text; null when not a number. The value keeps all its places
 * (a unit cost has four): the product is rounded once, half away from zero.
 */
export function mulMoney(value: string, quantity: number): string | null {
  const match = DECIMAL.exec(value)
  if (!match || !Number.isSafeInteger(quantity)) return null
  const [, sign, whole = '0', fraction = ''] = match
  const places = fraction.padEnd(2, '0')
  const product = BigInt(whole + places) * BigInt(quantity) * (sign ? -1n : 1n)
  const scale = 10n ** BigInt(places.length - 2)
  const size = product < 0n ? -product : product
  const rounded = size / scale + ((size % scale) * 2n >= scale ? 1n : 0n)
  return fromPiasters(product < 0n ? -rounded : rounded)
}
