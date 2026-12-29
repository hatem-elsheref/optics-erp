import type { TFunction } from 'i18next'
import { z } from 'zod'

import type { Supplier, SupplierInput } from './api'

/**
 * The backend's rules (`ValidatesSupplierInput`) that can be checked here. Phones are the server's call
 * (`phone_invalid`).
 */
export function supplierSchema(t: TFunction) {
  const atMost = (max: number) => z.string().trim().max(max, t('errors.max', { max }))
  return z.object({
    name: atMost(120)
      .min(1, t('errors.required'))
      .min(2, t('errors.min', { min: 2 })),
    mobile: atMost(64),
    phone_alt: atMost(64),
    address: atMost(255),
    tax_id: atMost(40),
    notes: atMost(2000),
  })
}

export type SupplierValues = z.input<ReturnType<typeof supplierSchema>>

export const defaultsOf = (supplier?: Supplier, name = ''): SupplierValues => ({
  name: supplier?.name ?? name,
  mobile: supplier?.mobile ?? '',
  phone_alt: supplier?.phone_alt ?? '',
  address: supplier?.address ?? '',
  tax_id: supplier?.tax_id ?? '',
  notes: supplier?.notes ?? '',
})

/** What the API takes: blanks as null. */
export const toInput = (values: SupplierValues): SupplierInput => ({
  name: values.name.trim(),
  mobile: values.mobile.trim() || null,
  phone_alt: values.phone_alt.trim() || null,
  address: values.address.trim() || null,
  tax_id: values.tax_id.trim() || null,
  notes: values.notes.trim() || null,
})
