import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState, type FormEvent } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { receiptPath } from '@/lib/suppliers'
import { useActiveBranch } from '@/lib/useActiveBranch'
import type { VariantLookup } from '@/lib/variants'

import type { Receipt } from './api'
import { useSubmitReceipt } from './hooks'
import {
  blankReceipt,
  lineOf,
  quantityOf,
  receiptSchema,
  toReceiptBody,
  valuesOf,
  type ReceiptValues,
} from './receiptSchema'
import { useLastPrices } from './useLastPrices'

/**
 * The receipt form: lines (one per scan, a repeat scan one more), the supplier's last prices, and Save draft / Post in
 * the branch active when pressed. After a save whose post failed, the draft exists: a retry replaces it.
 */
export function useReceiptForm(draft: Receipt | null) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const branchId = useActiveBranch()
  const [defaults] = useState(() => (draft ? valuesOf(draft) : blankReceipt()))
  const form = useForm<ReceiptValues>({ resolver: zodResolver(receiptSchema(t)), defaultValues: defaults })
  const lines = useFieldArray({ control: form.control, name: 'lines' })
  const [savedId, setSavedId] = useState<string | null>(draft?.id ?? null)
  const saved = useRef(false)
  // Scans still being looked up: a save now would leave them out.
  const [scanning, setScanning] = useState(false)
  const prices = useLastPrices(form)
  const submit = useSubmitReceipt(setSavedId)

  /** A scan or a pick: one more on its line, else a new line at the supplier's last price. */
  const add = (variant: VariantLookup) => {
    const index = form.getValues('lines').findIndex((line) => line.variant_id === variant.id)
    if (index >= 0) {
      const now = quantityOf(form.getValues(`lines.${index}.quantity`)) ?? 0
      form.setValue(`lines.${index}.quantity`, String(now + 1), { shouldDirty: true })
      form.clearErrors(`lines.${index}.quantity`)
      return
    }
    lines.append(lineOf(variant), { shouldFocus: false })
    form.clearErrors('lines')
    prices.fill([variant.id])
  }

  // Both buttons submit (so a press waits for scans the same way); the one pressed says whether to post. Enter in a
  // field presses the first, Save draft: never a post by accident.
  const posting = useRef(false)
  // A second press before the first one's request started (validation is async) must not send twice.
  const inFlight = useRef(false)

  const send = (event: FormEvent) => {
    event.preventDefault()
    const post = posting.current
    posting.current = false
    if (scanning) return
    void form.handleSubmit((values) => {
      if (inFlight.current || branchId === null) return
      inFlight.current = true
      submit.mutate(
        { id: savedId, body: toReceiptBody(values), post, branchId },
        {
          onSuccess: (receipt) => {
            saved.current = true
            toast.success(
              post
                ? t('purchases.form.posted', { number: `\u2066${receipt.number ?? ''}\u2069` })
                : t('purchases.form.draftSaved'),
            )
            void navigate(receiptPath(receipt))
          },
          onError: (error) => {
            const rest = applyServerErrors(form, error)
            if (rest) toast.error(rest)
          },
          onSettled: () => void (inFlight.current = false),
        },
      )
    })(event)
  }

  return {
    form,
    lines,
    add,
    submit: send,
    /** On each button's click, before the form submits. */
    intend: (post: boolean) => () => void (posting.current = post),
    setScanning,
    busy: submit.isPending || scanning,
    saved,
    onSupplier: prices.refill,
  }
}
