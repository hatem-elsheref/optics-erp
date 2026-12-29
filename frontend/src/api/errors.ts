import type { FieldValues, Path, UseFormReturn } from 'react-hook-form'

import i18n from '@/i18n'
import { floorMoney, formatMoney } from '@/lib/money'

import { ApiError, type FieldError } from './http'

/** Parameters that are amounts of money, per code: written like every figure ("1,250.00"), kept whole in Arabic. */
const MONEY_PARAMS: Partial<Record<string, readonly string[]>> = {
  allocation_exceeds: ['left'],
  cost_exceeds_stock_value: ['max'],
}

/** Ceilings with more than two places: shown rounded down, so the figure shown is one the server takes. */
const FLOORED: Partial<Record<string, readonly string[]>> = { cost_exceeds_stock_value: ['max'] }

/**
 * The sentence for an error code, the server's or one the client found itself (same code, same params), so both read
 * alike: money params are formatted and isolated (U+2066/2069) so they stay left to right inside Arabic.
 */
export function errorText(code: string, params: FieldError['params'] = {}): string {
  const replace: Record<string, unknown> = { ...params }
  for (const name of MONEY_PARAMS[code] ?? []) {
    const value = replace[name]
    if (typeof value !== 'string' && typeof value !== 'number') continue
    const text = FLOORED[code]?.includes(name) ? (floorMoney(String(value)) ?? String(value)) : String(value)
    replace[name] = `\u2066${formatMoney(text)}\u2069`
  }
  return i18n.t([`errors.${code}`, 'errors.invalid'] as never, { replace }) as string
}

const translate = ({ code, params }: FieldError): string => errorText(code, params)

const join = (messages: string[]): string => [...new Set(messages)].join(' ')

/** One sentence for a toast, whatever was thrown. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return i18n.t('errors.unknown')
  // A suspended shop is named even when the body could not be read.
  if (error.status === 402) return i18n.t('errors.tenant_suspended')

  const entries = Object.values(error.errors).flat()
  return entries.length > 0 ? join(entries.map(translate)) : i18n.t('errors.unknown')
}

/** The form field a server key belongs to, or null if the form has none. */
function fieldFor(values: unknown, key: string): string | null {
  const parts = key.split('.')
  let node = values
  for (const [index, part] of parts.entries()) {
    if (typeof node !== 'object' || node === null || !Object.hasOwn(node, part)) return null
    // `branch_ids.1`: a list of plain values is one field (a checkbox group), not one per item.
    const child = (node as Record<string, unknown>)[part]
    if (Array.isArray(node) && index === parts.length - 1 && typeof child !== 'object') {
      return parts.slice(0, -1).join('.')
    }
    node = child
  }
  return key
}

/**
 * Puts a refused request's errors on the form's fields. Returns what had no field, for a toast, else null.
 * Fields are found through `defaultValues`, so a form must give every field one.
 */
export function applyServerErrors<Values extends FieldValues, Context = unknown, Output = Values>(
  form: UseFormReturn<Values, Context, Output>,
  error: unknown,
): string | null {
  if (!(error instanceof ApiError) || Object.keys(error.errors).length === 0) return errorMessage(error)

  const fields = new Map<string, string[]>()
  const rest: string[] = []
  for (const [key, entries] of Object.entries(error.errors)) {
    const messages = entries.map(translate)
    const field = fieldFor(form.getValues(), key)
    if (field === null) rest.push(...messages)
    else fields.set(field, [...(fields.get(field) ?? []), ...messages])
  }

  let first = true
  for (const [field, messages] of fields) {
    form.setError(field as Path<Values>, { type: 'server', message: join(messages) }, { shouldFocus: first })
    first = false
  }

  return rest.length > 0 ? join(rest) : null
}
