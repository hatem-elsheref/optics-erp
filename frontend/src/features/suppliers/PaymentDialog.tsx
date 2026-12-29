import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { FormSheet, FormSheetCancel } from '@/components/FormSheet'
import { Button } from '@/components/ui/button'
import { ulid } from '@/lib/ulid'
import { useActiveBranch } from '@/lib/useActiveBranch'

import { useAllOutstanding, useRecordPayment } from './accountHooks'
import type { Supplier } from './api'
import { isolatedMoney } from './format'
import { PaymentFields } from './PaymentFields'
import { PaymentPicks } from './PaymentPicks'
import {
  onPaymentFields,
  paymentDefaults,
  picksOverPayment,
  paymentSchema,
  toPaymentBody,
  type PaymentValues,
} from './paymentSchema'

type Props = { supplier: Supplier; onClose: () => void; returnFocus: HTMLElement | null }

/**
 * Pays a supplier: amount (what is owed, to start with), method, cheque fields, and how it is allocated. A second press
 * while saving does nothing; a retry after a failure sends the same `client_ref`, so a payment the server did record
 * comes back instead of a second one. Mounted only while open: each opening is a new payment with a new ref.
 */
export function PaymentDialog({ supplier, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  // Read once: the payment is recorded in the branch the dialog was opened in.
  const [branchId] = useState(useActiveBranch())
  const [clientRef] = useState(ulid)
  const outstanding = useAllOutstanding(supplier.id)
  const receipts = outstanding.data
  const form = useForm<PaymentValues>({
    resolver: zodResolver(paymentSchema(t, receipts ?? [])),
    defaultValues: paymentDefaults(supplier, []),
  })
  const record = useRecordPayment()
  const busy = record.isPending && !record.isPaused

  // The open receipts come after the sheet: their rows join the form untouched.
  useEffect(() => {
    if (!receipts) return
    form.resetField('allocations', { defaultValue: paymentDefaults(supplier, receipts).allocations })
  }, [receipts, supplier, form])

  const submit = form.handleSubmit((values) => {
    if (record.isPending || branchId === null) return
    const { body, rows } = toPaymentBody(supplier.id, values, receipts ?? [])
    record.mutate(
      { body: { ...body, client_ref: clientRef }, branchId },
      {
        onSuccess: onClose,
        onError: (error) => {
          const rest = applyServerErrors(form, onPaymentFields(error, rows))
          // Said as the client's own check says it, not as one receipt overpaid.
          if (picksOverPayment(error))
            form.setError('picks', { type: 'server', message: t('suppliers.payment.picksOverAmount') })
          if (rest) toast.error(rest)
        },
      },
    )
  })

  return (
    <FormSheet
      title={t('suppliers.payment.title', { name: supplier.name })}
      description={t('suppliers.payment.hint', { balance: isolatedMoney(supplier.balance) })}
      wide
      busy={busy}
      dirty={form.formState.isDirty && !busy}
      returnFocus={returnFocus}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <FormSheetCancel>{t('common.cancel')}</FormSheetCancel>
          <Button type="submit" aria-disabled={record.isPending || undefined} loading={busy}>
            {t('suppliers.payment.save')}
          </Button>
        </>
      }
    >
      <PaymentFields form={form} />
      <PaymentPicks form={form} receipts={receipts} />
    </FormSheet>
  )
}
