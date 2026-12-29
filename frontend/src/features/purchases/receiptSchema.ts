import type { TFunction } from 'i18next'
import { z } from 'zod'

import { latinDigits } from '@/lib/barcode'
import { addMoney, compareMoney, formatMoney, mulMoney, subMoney } from '@/lib/money'
import { cairoToday } from '@/lib/time'
import type { ProductKind, VariantLookup } from '@/lib/variants'

import type { Receipt, ReceiptBody } from './api'

export const MAX_LINES = 500
const MAX_QUANTITY = 100_000
const COST = /^\d{1,10}(\.\d{1,4})?$/
const MONEY = /^\d{1,12}(\.\d{1,2})?$/

/** What was typed as a plain number: Latin digits, "." for the Arabic decimal mark, no grouping. */
export const typed = (text: string) => latinDigits(text).replace(/٫/g, '.').replace(/[,\s]/g, '')

/** A typed quantity (any digits) as a whole number, or null. */
export const quantityOf = (text: string): number | null => (/^\d{1,6}$/.test(typed(text)) ? Number(typed(text)) : null)

export type ReceiptLine = {
  variant_id: string
  quantity: string
  unit_cost: string
  /** Shown only. */
  name: string
  label: string | null
  kind: ProductKind
  sku: string
  location: string | null
  archived: boolean
  /** The supplier's last invoiced price, when there is one (the cost started from it). */
  last: { cost: string; on: string } | null
}

export type ReceiptValues = {
  supplier_id: string
  supplier_invoice_no: string
  supplier_invoice_date: string
  received_on: string
  discount: string
  tax: string
  note: string
  lines: ReceiptLine[]
}

export const blankReceipt = (): ReceiptValues => ({
  supplier_id: '',
  supplier_invoice_no: '',
  supplier_invoice_date: '',
  received_on: cairoToday(),
  discount: '',
  tax: '',
  note: '',
  lines: [],
})

export const lineOf = (variant: VariantLookup): ReceiptLine => ({
  variant_id: variant.id,
  quantity: '1',
  unit_cost: '',
  name: variant.product.name,
  label: variant.label,
  kind: variant.product.kind,
  sku: variant.sku,
  location: variant.location_here ?? null,
  archived: Boolean(variant.archived_at ?? variant.product.archived_at),
  last: null,
})

/** A saved draft as the form edits it (its costs are sent to whoever may enter them). */
export const valuesOf = (receipt: Receipt): ReceiptValues => ({
  supplier_id: receipt.supplier.id,
  supplier_invoice_no: receipt.supplier_invoice_no ?? '',
  supplier_invoice_date: receipt.supplier_invoice_date ?? '',
  received_on: receipt.received_on,
  discount: compareMoney(receipt.discount, '0') === 0 ? '' : receipt.discount,
  tax: compareMoney(receipt.tax, '0') === 0 ? '' : receipt.tax,
  note: receipt.note ?? '',
  lines: receipt.lines.map((line) => ({
    variant_id: line.variant.id,
    quantity: String(line.quantity),
    unit_cost: line.unit_cost ?? '',
    name: line.product.name,
    label: line.variant.label,
    kind: line.product.kind,
    sku: line.variant.sku,
    location: line.location_here,
    archived: Boolean(line.variant.archived_at ?? line.product.archived_at),
    last: null,
  })),
})

/** A unit cost as written: grouped like money, its third and fourth places kept only when they say something. */
export function costText(cost: string): string {
  const match = /^(\d+)\.(\d{2})(\d{0,2})$/.exec(cost)
  if (!match || /^0*$/.test(match[3]!)) return formatMoney(cost)
  return `${formatMoney(`${match[1]}.${match[2]}`)}${match[3]!.replace(/0+$/, '')}`
}

/** A line's total (quantity × unit cost, to the piaster); null until both are numbers. */
export function lineTotal(line: Pick<ReceiptLine, 'quantity' | 'unit_cost'>): string | null {
  const quantity = quantityOf(line.quantity)
  const cost = typed(line.unit_cost)
  return quantity === null || !COST.test(cost) ? null : mulMoney(cost, quantity)
}

/** Subtotal, then total = subtotal − discount + tax, as the server adds them up. */
export function totalsOf(values: Pick<ReceiptValues, 'lines' | 'discount' | 'tax'>) {
  const subtotal = values.lines.reduce((sum, line) => addMoney(sum, lineTotal(line) ?? '0') ?? sum, '0.00')
  const money = (text: string) => (MONEY.test(typed(text)) ? typed(text) : '0')
  const total = addMoney(subMoney(subtotal, money(values.discount)) ?? subtotal, money(values.tax)) ?? subtotal
  return { subtotal, total }
}

/** Mirrors `StoreReceiptRequest`. */
export const receiptSchema = (t: TFunction) =>
  z
    .object({
      supplier_id: z.string().min(1, t('errors.required')),
      supplier_invoice_no: z.string().max(60, t('errors.max', { max: 60 })),
      supplier_invoice_date: z.string(),
      received_on: z.string().min(1, t('errors.required')),
      discount: z.string(),
      tax: z.string(),
      note: z.string().max(2000, t('errors.max', { max: 2000 })),
      lines: z
        .array(z.custom<ReceiptLine>())
        .min(1, t('purchases.form.noLines'))
        .max(MAX_LINES, t('errors.max', { max: MAX_LINES })),
    })
    .superRefine((values, context) => {
      const refuse = (path: (string | number)[], message: string) => context.addIssue({ code: 'custom', path, message })
      for (const name of ['discount', 'tax'] as const) {
        const value = typed(values[name])
        if (value !== '' && !MONEY.test(value)) refuse([name], t('errors.decimal'))
      }
      values.lines.forEach((line, index) => {
        const quantity = quantityOf(line.quantity)
        if (quantity === null || quantity < 1) refuse(['lines', index, 'quantity'], t('errors.min', { min: 1 }))
        else if (quantity > MAX_QUANTITY) refuse(['lines', index, 'quantity'], t('errors.max', { max: MAX_QUANTITY }))
        const cost = typed(line.unit_cost)
        if (cost === '') refuse(['lines', index, 'unit_cost'], t('errors.required'))
        else if (!COST.test(cost)) refuse(['lines', index, 'unit_cost'], t('errors.regex'))
      })
      const discount = typed(values.discount)
      if (MONEY.test(discount) && compareMoney(discount, totalsOf(values).subtotal) === 1)
        refuse(['discount'], t('purchases.form.discountOver'))
    })

/** The body to send: blanks as null, numbers as the API takes them. */
export const toReceiptBody = (values: ReceiptValues): ReceiptBody => ({
  supplier_id: values.supplier_id,
  supplier_invoice_no: values.supplier_invoice_no.trim() || null,
  supplier_invoice_date: values.supplier_invoice_date || null,
  received_on: values.received_on,
  discount: typed(values.discount) || '0',
  tax: typed(values.tax) || '0',
  note: values.note.trim() || null,
  lines: values.lines.map((line) => ({
    variant_id: line.variant_id,
    quantity: quantityOf(line.quantity)!,
    unit_cost: typed(line.unit_cost),
  })),
})
