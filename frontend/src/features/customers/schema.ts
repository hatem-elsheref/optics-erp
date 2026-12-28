import type { TFunction } from 'i18next'
import type { UseFormReturn } from 'react-hook-form'
import { z } from 'zod'

import type { Customer, CustomerInput, Gender, Relationship } from './api'

/**
 * The backend's rules (`ValidatesCustomerInput`) that can be checked here. Phones are the server's call (any number
 * is accepted; Egyptian mobiles are normalised), so `phone_invalid` and `contact_required` come back from it.
 * `joining`: the customer goes into another's family, which needs the relationship.
 */
export function customerSchema(t: TFunction, joining: boolean) {
  const required = t('errors.required')
  const atMost = (max: number) => z.string().trim().max(max, t('errors.max', { max }))

  return z.object({
    name: atMost(120)
      .min(1, required)
      .min(2, t('errors.min', { min: 2 })),
    mobile: atMost(64),
    mobile_alt: atMost(64),
    gender: z.enum(['', 'male', 'female']),
    birth_mode: z.enum(['age', 'date']),
    age: z
      .string()
      .trim()
      .refine((age) => age === '' || /^\d+$/.test(age), t('errors.integer'))
      .refine((age) => age === '' || Number(age) <= 120, t('errors.max', { max: 120 })),
    birth_date: z.string(),
    notes: atMost(2000),
    whatsapp_opt_in: z.boolean(),
    relationship: z.string().refine((relationship) => !joining || relationship !== '', required),
  })
}

export type CustomerValues = z.input<ReturnType<typeof customerSchema>>
export type CustomerOutput = z.output<ReturnType<typeof customerSchema>>
type Output = CustomerOutput
export type CustomerFormApi = UseFormReturn<CustomerValues, unknown, CustomerOutput>

/** The form's starting values: a customer's, or a new one's with what was typed in the list search. */
export function defaultsOf(customer?: Customer, initial: { name?: string; mobile?: string } = {}): CustomerValues {
  const byAge = customer?.birth_date_estimated && customer.age !== null
  return {
    name: customer?.name ?? initial.name ?? '',
    mobile: customer?.mobile ?? initial.mobile ?? '',
    mobile_alt: customer?.mobile_alt ?? '',
    gender: customer?.gender ?? '',
    birth_mode: customer && !byAge && customer.birth_date ? 'date' : 'age',
    age: byAge ? String(customer.age) : '',
    birth_date: byAge ? '' : (customer?.birth_date ?? ''),
    notes: customer?.notes ?? '',
    whatsapp_opt_in: customer?.whatsapp_opt_in ?? false,
    relationship: '',
  }
}

/** What the API takes: blanks as null, the birth date as an age or a date (one of them), only when `birth` is sent. */
export function toInput(values: Output, birth = true): CustomerInput {
  const input: CustomerInput = {
    name: values.name,
    mobile: values.mobile || null,
    mobile_alt: values.mobile_alt || null,
    gender: (values.gender || null) as Gender | null,
    notes: values.notes || null,
    whatsapp_opt_in: values.whatsapp_opt_in,
  }
  if (!birth) return input
  if (values.birth_mode === 'age' && values.age !== '') return { ...input, age: Number(values.age) }
  return { ...input, birth_date: values.birth_mode === 'date' ? values.birth_date || null : null }
}

export const relationshipOf = (values: Output) => values.relationship as Relationship
