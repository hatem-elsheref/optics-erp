import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState, type FormEvent } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { returnPath } from '@/lib/suppliers'
import { useActiveBranch } from '@/lib/useActiveBranch'
import type { VariantLookup } from '@/lib/variants'

import type { Receipt } from './api'
import { useRecordReturn } from './hooks'
import { fromReceipt, onReturnRows, returnLineOf, returnSchema, toReturnBody, type ReturnValues } from './returnSchema'

/**
 * A return to the supplier: from a posted receipt (its lines, how many to send back of each; costs and tax come from
 * the receipt) or blank (scanned lines, the branch's average cost unless one is typed). Recorded in the active branch.
 */
export function useReturnForm(receipt: Receipt | null) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const branchId = useActiveBranch()
  const [defaults] = useState(() => fromReceipt(receipt))
  const form = useForm<ReturnValues>({
    resolver: zodResolver(returnSchema(t, receipt?.received_on ?? null)),
    defaultValues: defaults,
  })
  const lines = useFieldArray({ control: form.control, name: 'lines' })
  const saved = useRef(false)
  const [scanning, setScanning] = useState(false)
  const record = useRecordReturn()

  /** Blank only: a scan adds a line, or one more on it. */
  const add = (variant: VariantLookup) => {
    const index = form.getValues('lines').findIndex((line) => line.variant_id === variant.id)
    if (index < 0) {
      lines.append(returnLineOf(variant), { shouldFocus: false })
      form.clearErrors('lines')
      return
    }
    const now = Number(form.getValues(`lines.${index}.quantity`)) || 0
    form.setValue(`lines.${index}.quantity`, String(now + 1), { shouldDirty: true })
  }

  const send = (values: ReturnValues) => {
    if (scanning || record.isPending || branchId === null) return
    const { body, rows } = toReturnBody(values)
    record.mutate(
      { body, branchId },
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
