import type { TFunction } from 'i18next'
import { z } from 'zod'

import { latinDigits } from '@/lib/barcode'
import { mulMoney } from '@/lib/money'
import { cairoToday } from '@/lib/time'
import type { ProductKind, VariantLookup } from '@/lib/variants'

import { REASONS, type AdjustmentBody, type Reason } from './api'

const MAX_QUANTITY = 1_000_000
export const MAX_LINES = 1000

/** `opening` and `found` bring stock in, `damaged` and `lost` take it out; the others are signed. */
export const bringsIn = (reason: Reason) => reason === 'opening' || reason === 'found'
export const isLoss = (reason: Reason) => reason === 'damaged' || reason === 'lost'
export const isSigned = (reason: Reason) => !bringsIn(reason) && !isLoss(reason)

/** What was typed as a plain number: Latin digits, "-" for a minus. */
const typed = (text: string) => latinDigits(text).replace(/−/g, '-').replace(/٫/g, '.').trim()

/** The quantity as a whole number, or null. */
export function quantityOf(text: string): number | null {
  const value = typed(text)
  return /^[+-]?\d{1,7}$/.test(value) ? Number(value) : null
}

/** Whether the line states what a unit cost: it comes in, and the person may see costs. */
export function asksCost(reason: Reason, quantity: string, seesCosts: boolean): boolean {
  if (!seesCosts || isLoss(reason)) return false
  return bringsIn(reason) || !typed(quantity).startsWith('-')
}

/** What a line's stated cost comes to (cost × quantity); null while none is asked or typed. */
export function lineValue(reason: Reason, line: AdjustmentLine, seesCosts: boolean): string | null {
  const quantity = quantityOf(line.quantity)
  if (quantity === null || !asksCost(reason, line.quantity, seesCosts)) return null
  return mulMoney(typed(line.unit_cost), quantity)
}

export type AdjustmentLine = {
  variant_id: string
  quantity: string
  unit_cost: string
  /** Shown only. */
  name: string
  label: string | null
  kind: ProductKind
  sku: string
  /** The branch's shelf, shown beside the line. */
  location: string | null
}

export type AdjustmentValues = {
  reason: Reason
  adjusted_on: string
  note: string
  lines: AdjustmentLine[]
}

export const blankValues = (): AdjustmentValues => ({
  reason: 'count_correction',
  adjusted_on: cairoToday(),
  note: '',
  lines: [],
})

export const lineOf = (variant: VariantLookup): AdjustmentLine => ({
  variant_id: variant.id,
  quantity: '1',
  unit_cost: '',
  name: variant.product.name,
  label: variant.label,
  kind: variant.product.kind,
  sku: variant.sku,
  location: variant.location_here ?? null,
})

/** One more of a line already there, away from zero: a line counted as going out goes on going out. */
export function oneMore(quantity: string): string {
  const value = quantityOf(quantity) ?? 0
  return String(value < 0 ? value - 1 : value + 1)
}

/** Mirrors `StoreAdjustmentRequest`. */
export const adjustmentSchema = (t: TFunction, seesCosts: boolean) =>
  z
    .object({
      reason: z.enum(REASONS),
      adjusted_on: z.string().min(1, t('errors.required')),
      note: z.string().max(2000, t('errors.max', { max: 2000 })),
      lines: z
        .array(z.custom<AdjustmentLine>())
        .min(1, t('adjustment.noLines'))
        .max(MAX_LINES, t('errors.max', { max: MAX_LINES })),
    })
    .superRefine(({ reason, lines }, context) => {
      lines.forEach((line, index) => {
        const refuse = (field: 'quantity' | 'unit_cost', message: string) =>
          context.addIssue({ code: 'custom', path: ['lines', index, field], message })

        const quantity = quantityOf(line.quantity)
        if (quantity === null) refuse('quantity', t('errors.integer'))
        else if (quantity === 0) refuse('quantity', t('errors.not_zero'))
        else if (quantity < 0 && !isSigned(reason)) refuse('quantity', t('errors.min', { min: 1 }))
        else if (Math.abs(quantity) > MAX_QUANTITY) refuse('quantity', t('errors.max', { max: MAX_QUANTITY }))

        if (!asksCost(reason, line.quantity, seesCosts)) return
        const cost = typed(line.unit_cost)
        if (cost === '') {
          if (bringsIn(reason)) refuse('unit_cost', t('errors.required'))
        } else if (!/^\d{1,10}(\.\d{1,4})?$/.test(cost)) refuse('unit_cost', t('errors.regex'))
      })
    })

/** The body to post: a cost only where one is asked and typed. */
export function toBody(values: AdjustmentValues, seesCosts: boolean): AdjustmentBody {
  return {
    reason: values.reason,
    adjusted_on: values.adjusted_on,
    note: values.note.trim() || null,
    lines: values.lines.map((line) => {
      const cost = typed(line.unit_cost)
      return {
        variant_id: line.variant_id,
        quantity: quantityOf(line.quantity)!,
        ...(cost !== '' && asksCost(values.reason, line.quantity, seesCosts) ? { unit_cost: cost } : {}),
      }
    }),
  }
}
