import type { TFunction } from 'i18next'
import { z } from 'zod'

import { errorText } from '@/api/errors'
import { ApiError } from '@/api/http'
import { latinDigits } from '@/lib/barcode'
import { addMoney, compareMoney } from '@/lib/money'
import { PAYMENT_METHODS, type PaymentMethod, type ReceiptRow, type Supplier } from '@/lib/suppliers'
import { cairoToday } from '@/lib/time'

import type { PaymentBody } from './api'

/** Typed money as the API takes it: Latin digits, "-" for a minus sign, "." for the Arabic decimal mark. */
export const typedMoney = (text: string) =>
  latinDigits(text).replace(/[−–]/g, '-').replace(/٫/g, '.').replace(/[,\s]/g, '')

/** Positive, at most two places (`StorePaymentRequest` MONEY). */
const MONEY = /^\d{1,12}(\.\d{1,2})?$/
const positive = (text: string) => MONEY.test(text) && compareMoney(text, '0') === 1

export const MODES = ['auto', 'pick', 'advance'] as const
export type Mode = (typeof MODES)[number]

export type PaymentValues = {
  amount: string
  method: PaymentMethod
  paid_on: string
  reference: string
  cheque_no: string
  cheque_due_on: string
  note: string
  mode: Mode
  /** Carries the picks' own error (Σ over the amount, nothing picked); never sent. */
  picks: string
  /** One row per outstanding receipt, in their order (the receipt is taken from that list); empty is not picked. */
  allocations: { amount: string }[]
}

/** The amount starts at what is owed (nothing when the supplier owes the shop). */
export const paymentDefaults = (supplier: Supplier, receipts: ReceiptRow[]): PaymentValues => ({
  amount: compareMoney(supplier.balance, '0') === 1 ? supplier.balance : '',
  method: 'cash',
  paid_on: cairoToday(),
  reference: '',
  cheque_no: '',
  cheque_due_on: '',
  note: '',
  mode: 'auto',
  picks: '',
  allocations: receipts.map(() => ({ amount: '' })),
})

/** The server's rules that can be checked here; the left on each receipt is checked again by the server. */
export function paymentSchema(t: TFunction, receipts: ReceiptRow[]) {
  return z.custom<PaymentValues>().superRefine((values, ctx) => {
    const refuse = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message })
    const amount = typedMoney(values.amount)
    if (amount === '') refuse(['amount'], t('errors.required'))
    else if (!positive(amount)) refuse(['amount'], t('errors.invalid'))
    if (!PAYMENT_METHODS.includes(values.method)) refuse(['method'], t('errors.required'))
    if (values.paid_on === '') refuse(['paid_on'], t('errors.required'))
    if (values.method === 'cheque') {
      if (values.cheque_no.trim() === '') refuse(['cheque_no'], t('errors.cheque_fields_required'))
      if (values.cheque_due_on === '') refuse(['cheque_due_on'], t('errors.cheque_fields_required'))
    }
    if (values.mode !== 'pick') return

    let sum = '0.00'
    let picked = 0
    values.allocations.forEach((row, index) => {
      const typed = typedMoney(row.amount)
      if (typed === '') return
      const path = ['allocations', index, 'amount']
      if (!positive(typed)) return refuse(path, t('errors.invalid'))
      const left = receipts[index]?.left ?? '0'
      // The same sentence as the server's: `errorText` formats `left` the same way on both paths.
      if (compareMoney(typed, left) === 1) refuse(path, errorText('allocation_exceeds', { left }))
      sum = addMoney(sum, typed) ?? sum
      picked++
    })
    if (picked === 0) refuse(['picks'], t('suppliers.payment.pickNone'))
    else if (positive(amount) && compareMoney(sum, amount) === 1)
      refuse(['picks'], t('suppliers.payment.picksOverAmount'))
  })
}

/** What the API takes, and which form row each sent allocation came from (to put its errors back on that row). */
export function toPaymentBody(
  supplierId: string,
  values: PaymentValues,
  receipts: ReceiptRow[],
): { body: PaymentBody; rows: number[] } {
  const cheque = values.method === 'cheque'
  const body: PaymentBody = {
    supplier_id: supplierId,
    amount: typedMoney(values.amount),
    method: values.method,
    paid_on: values.paid_on,
    reference: values.reference.trim() || null,
    cheque_no: cheque ? values.cheque_no.trim() : null,
    cheque_due_on: cheque ? values.cheque_due_on : null,
    note: values.note.trim() || null,
  }
  const rows: number[] = []
  if (values.mode === 'advance') body.allocations = []
  if (values.mode === 'pick') {
    body.allocations = values.allocations.flatMap((row, index) => {
      const amount = typedMoney(row.amount)
      const receipt = receipts[index]
      if (amount === '' || !receipt) return []
      rows.push(index)
      return [{ receipt_id: receipt.id, amount }]
    })
  }
  return { body, rows }
}

/**
 * The server's `allocations.<i>.*` count the sent picks; they go back on the form row the pick came from (under its
 * amount). `allocations` itself (Σ over the amount) goes to `picks`.
 */
export function onPaymentFields(error: unknown, rows: number[]): unknown {
  if (!(error instanceof ApiError)) return error
  const errors: Record<string, ApiError['errors'][string]> = {}
  for (const [key, entries] of Object.entries(error.errors)) {
    const match = /^allocations\.(\d+)\./.exec(key)
    const row = match ? rows[Number(match[1])] : undefined
    const field = key === 'allocations' ? 'picks' : row === undefined ? key : `allocations.${row}.amount`
    errors[field] = [...(errors[field] ?? []), ...entries]
  }
  return new ApiError(error.status, error.message, errors, error.retryAfter)
}

/** The server found the picks add up to more than the payment (`allocation_exceeds` on `allocations` itself). */
export const picksOverPayment = (error: unknown) =>
  error instanceof ApiError && (error.errors.allocations ?? []).some((entry) => entry.code === 'allocation_exceeds')
