import type { TFunction } from 'i18next'
import { z } from 'zod'

import { errorText } from '@/api/errors'
import { ApiError } from '@/api/http'
import { cairoToday } from '@/lib/time'
import type { ProductKind, VariantLookup } from '@/lib/variants'

import type { Receipt, ReturnBody } from './api'
import { quantityOf, typed } from './receiptSchema'

const COST = /^\d{1,10}(\.\d{1,4})?$/
const MONEY = /^\d{1,12}(\.\d{1,2})?$/
const MAX_QUANTITY = 100_000

export type ReturnLine = {
  variant_id: string
  quantity: string
  /** Unlinked only (blank: the branch's average). */
  unit_cost: string
  name: string
  label: string | null
  kind: ProductKind
  sku: string
  location: string | null
  /** Linked: what is still left to return of it (received − returned already, over its receipt lines). */
  returnable: number | null
}

export type ReturnValues = {
  supplier_id: string
  goods_receipt_id: string
  returned_on: string
  reason: string
  tax: string
  lines: ReturnLine[]
}

/** What is left to return of a receipt, every line together (0: everything went back). */
export const returnableOf = (receipt: Receipt) =>
  receipt.lines.reduce((sum, line) => sum + Math.max(0, line.quantity - line.returned_quantity), 0)

/** From a receipt: one line per variant still returnable (summed over its lines), nothing typed yet. */
export function fromReceipt(receipt: Receipt | null): ReturnValues {
  const lines = new Map<string, ReturnLine>()
  for (const line of receipt?.lines ?? []) {
    const left = Math.max(0, line.quantity - line.returned_quantity)
    const known = lines.get(line.variant.id)
    if (known) known.returnable = (known.returnable ?? 0) + left
    else
      lines.set(line.variant.id, {
        variant_id: line.variant.id,
        quantity: '',
        unit_cost: '',
        name: line.product.name,
        label: line.variant.label,
        kind: line.product.kind,
        sku: line.variant.sku,
        location: line.location_here,
        returnable: left,
      })
  }
  return {
    supplier_id: receipt?.supplier.id ?? '',
    goods_receipt_id: receipt?.id ?? '',
    returned_on: cairoToday(),
    reason: '',
    tax: '',
    lines: [...lines.values()].filter((line) => line.returnable !== 0),
  }
}

export const returnLineOf = (variant: VariantLookup): ReturnLine => ({
  variant_id: variant.id,
  quantity: '1',
  unit_cost: '',
  name: variant.product.name,
  label: variant.label,
  kind: variant.product.kind,
  sku: variant.sku,
  location: variant.location_here ?? null,
  returnable: null,
})

/** Mirrors `StoreReturnRequest`; linked, a quantity over what the receipt brought or a date before it is refused here. */
export const returnSchema = (t: TFunction, receivedOn: string | null) =>
  z
    .object({
      supplier_id: z.string().min(1, t('errors.required')),
      goods_receipt_id: z.string(),
      returned_on: z.string().min(1, t('errors.required')),
      reason: z
        .string()
        .trim()
        .min(1, t('errors.required'))
        .max(500, t('errors.max', { max: 500 })),
      tax: z.string(),
      lines: z.array(z.custom<ReturnLine>()),
    })
    .superRefine((values, context) => {
      const refuse = (path: (string | number)[], message: string) => context.addIssue({ code: 'custom', path, message })
      if (receivedOn && values.returned_on && values.returned_on < receivedOn)
        refuse(['returned_on'], errorText('return_before_receipt', { date: receivedOn }))
      if (typed(values.tax) !== '' && !MONEY.test(typed(values.tax))) refuse(['tax'], t('errors.decimal'))
      let filled = 0
      values.lines.forEach((line, index) => {
        if (line.returnable !== null && typed(line.quantity) === '') return
        filled++
        const quantity = quantityOf(line.quantity)
        if (quantity === null || quantity < 1) refuse(['lines', index, 'quantity'], t('errors.min', { min: 1 }))
        else if (line.returnable !== null && quantity > line.returnable)
          refuse(['lines', index, 'quantity'], errorText('return_exceeds_receipt', { available: line.returnable }))
        else if (quantity > MAX_QUANTITY) refuse(['lines', index, 'quantity'], t('errors.max', { max: MAX_QUANTITY }))
        const cost = typed(line.unit_cost)
        if (cost !== '' && !COST.test(cost)) refuse(['lines', index, 'unit_cost'], t('errors.regex'))
      })
      if (filled === 0) refuse(['lines'], t('purchases.returns.noLines'))
    })

/** The body and, for each sent line, the form row it came from (a linked return sends only the lines filled). */
export function toReturnBody(values: ReturnValues): { body: ReturnBody; rows: number[] } {
  const linked = values.goods_receipt_id !== ''
  const rows: number[] = []
  const lines = values.lines.flatMap((line, index) => {
    if (typed(line.quantity) === '') return []
    rows.push(index)
    const cost = typed(line.unit_cost)
    return [
      {
        variant_id: line.variant_id,
        quantity: quantityOf(line.quantity)!,
        ...(!linked && cost ? { unit_cost: cost } : {}),
      },
    ]
  })
  const body: ReturnBody = {
    supplier_id: values.supplier_id,
    goods_receipt_id: linked ? values.goods_receipt_id : null,
    returned_on: values.returned_on,
    reason: values.reason.trim(),
    lines,
  }
  if (!linked && typed(values.tax) !== '') body.tax = typed(values.tax)
  return { body, rows }
}

/** The server's `lines.<i>.*` count the sent lines: back onto the form row each came from. */
export function onReturnRows(error: unknown, rows: number[]): unknown {
  if (!(error instanceof ApiError)) return error
  const errors = Object.fromEntries(
    Object.entries(error.errors).map(([key, value]) => {
      const match = /^lines\.(\d+)\.(.+)$/.exec(key)
      const row = match ? rows[Number(match[1])] : undefined
      return [match && row !== undefined ? `lines.${row}.${match[2]}` : key, value]
    }),
  )
  return new ApiError(error.status, error.message, errors, error.retryAfter)
}
