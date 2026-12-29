import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState, type FormEvent } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { returnPath } from '@/lib/suppliers'
import { ulid } from '@/lib/ulid'
import type { VariantLookup } from '@/lib/variants'

import type { Receipt } from './api'
import { useRecordReturn } from './hooks'
import { quantityOf } from './receiptSchema'
import { fromReceipt, onReturnRows, returnLineOf, returnSchema, toReturnBody, type ReturnValues } from './returnSchema'

/**
 * A return to the supplier: from a posted receipt (its lines, how many to send back of each; costs and tax come from
 * the receipt) or blank (scanned lines, the branch's average cost unless one is typed). Recorded in `branchId`, the
 * branch it was opened in (a linked one: its receipt's), whatever the switcher shows later.
 */
export function useReturnForm(receipt: Receipt | null, branchId: string) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [defaults] = useState(() => fromReceipt(receipt))
  const form = useForm<ReturnValues>({
    resolver: zodResolver(returnSchema(t, receipt?.received_on ?? null)),
    defaultValues: defaults,
  })
  const lines = useFieldArray({ control: form.control, name: 'lines' })
  const saved = useRef(false)
  // A second press before the first one's request started (validation is async) must not send twice.
  const inFlight = useRef(false)
  const [scanning, setScanning] = useState(false)
  const record = useRecordReturn()
  // One per form: every try of this return sends it, so a retry after a lost answer records nothing twice.
  const [clientRef] = useState(ulid)

  /** Blank only: a scan adds a line, or one more on it. */
  const add = (variant: VariantLookup) => {
    const index = form.getValues('lines').findIndex((line) => line.variant_id === variant.id)
    if (index < 0) {
      lines.append(returnLineOf(variant), { shouldFocus: false })
      form.clearErrors('lines')
      return
    }
    const now = quantityOf(form.getValues(`lines.${index}.quantity`)) ?? 0
    form.setValue(`lines.${index}.quantity`, String(now + 1), { shouldDirty: true })
  }

  const send = (values: ReturnValues) => {
    if (scanning || inFlight.current) return
    inFlight.current = true
    const { body, rows } = toReturnBody(values)
    record.mutate(
      { body: { ...body, client_ref: clientRef }, branchId },
      {
        onSuccess: ({ data }) => {
          saved.current = true
          toast.success(t('purchases.returns.recorded', { number: `\u2066${data.number}\u2069` }))
          void navigate(returnPath(data), { replace: true })
        },
        onError: (error) => {
          const rest = applyServerErrors(form, onReturnRows(error, rows))
          if (rest) toast.error(rest)
        },
        onSettled: () => void (inFlight.current = false),
      },
    )
  }

  return {
    form,
    lines,
    add,
    submit: (event: FormEvent) => void form.handleSubmit(send)(event),
    setScanning,
    busy: record.isPending || scanning,
    saved,
  }
}
