import type { TFunction } from 'i18next'
import { z } from 'zod'

import { errorText } from '@/api/errors'
import { ApiError } from '@/api/http'
import { latinDigits } from '@/lib/barcode'
import type { ProductKind, VariantLookup } from '@/lib/variants'

import type { TransferBody } from './transferApi'

const MAX_QUANTITY = 1_000_000
const MAX_LINES = 1000

export type TransferLine = {
  variant_id: string
  quantity: string
  /** Shown only. */
  name: string
  label: string | null
  kind: ProductKind
  sku: string
  location: string | null
  /** What the active branch held when the item was scanned; null when the lookup did not say. */
  available: number | null
}

export type TransferValues = { to_branch_id: string; note: string; lines: TransferLine[] }

export const blankTransfer = (): TransferValues => ({ to_branch_id: '', note: '', lines: [] })

/** A typed whole quantity (Arabic digits too), or null. */
export const transferQuantity = (text: string): number | null => {
  const value = latinDigits(text).trim()
  return /^\d{1,7}$/.test(value) ? Number(value) : null
}

export const transferLineOf = (variant: VariantLookup): TransferLine => ({
  variant_id: variant.id,
  quantity: '1',
  name: variant.product.name,
  label: variant.label,
  kind: variant.product.kind,
  sku: variant.sku,
  location: variant.location_here ?? null,
  available: variant.quantity_here ?? null,
})

/**
 * Mirrors `StoreTransferRequest`: a destination other than the current branch, a positive quantity per line, no more
 * than the branch held when scanned (the server decides at sending: `stock_insufficient`).
 */
export const transferSchema = (t: TFunction, currentBranchId: string | null) =>
  z
    .object({
      to_branch_id: z.string().min(1, t('errors.required')),
      note: z.string().max(2000, t('errors.max', { max: 2000 })),
      lines: z.array(z.custom<TransferLine>()),
    })
    .superRefine((values, context) => {
      const refuse = (path: (string | number)[], message: string) => context.addIssue({ code: 'custom', path, message })
      if (values.to_branch_id !== '' && values.to_branch_id === currentBranchId)
        refuse(['to_branch_id'], errorText('same_branch'))
      if (values.lines.length === 0) refuse(['lines'], t('transfers.form.noLines'))
      if (values.lines.length > MAX_LINES) refuse(['lines'], t('errors.max', { max: MAX_LINES }))
      values.lines.forEach((line, index) => {
        const quantity = transferQuantity(line.quantity)
        if (quantity === null || quantity < 1) refuse(['lines', index, 'quantity'], t('errors.min', { min: 1 }))
        else if (quantity > MAX_QUANTITY) refuse(['lines', index, 'quantity'], t('errors.max', { max: MAX_QUANTITY }))
        else if (line.available !== null && quantity > line.available)
          refuse(['lines', index, 'quantity'], errorText('stock_insufficient', { available: line.available }))
      })
    })

export const toTransferBody = (values: TransferValues): TransferBody => ({
  to_branch_id: values.to_branch_id,
  note: values.note.trim() === '' ? null : values.note.trim(),
  lines: values.lines.map((line) => ({ variant_id: line.variant_id, quantity: transferQuantity(line.quantity)! })),
})

/** The form sends every line in order, so `lines.<i>` is form line i; only `exists` on a line names the variant. */
export function onTransferFields(error: unknown): unknown {
  if (!(error instanceof ApiError)) return error
  const errors = Object.fromEntries(
    Object.entries(error.errors).map(([key, value]) => [
      key.replace(/^(lines\.\d+)\.variant_id$/, '$1.quantity'),
      value,
    ]),
  )
  return new ApiError(error.status, error.message, errors, error.retryAfter)
}
