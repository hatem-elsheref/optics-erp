import type { FieldValues, Path, UseFormReturn } from 'react-hook-form'

import i18n from '@/i18n'

import { ApiError, type FieldError } from './http'

const translate = ({ code, params }: FieldError): string =>
  i18n.t([`errors.${code}`, 'errors.invalid'] as never, { replace: params }) as string

const join = (messages: string[]): string => [...new Set(messages)].join(' ')

/** One sentence for a toast, whatever was thrown. */
export function errorMessage(error: unknown): string {
  // fetch rejects with TypeError when the server cannot be reached.
  if (!(error instanceof ApiError)) return i18n.t(error instanceof TypeError ? 'errors.network' : 'errors.unknown')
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
