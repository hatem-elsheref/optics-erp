import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState, type FormEvent } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { useActiveBranch } from '@/lib/useActiveBranch'
import type { VariantLookup } from '@/lib/variants'

import { transferPath } from './transferApi'
import { useSendTransfer } from './transferHooks'
import {
  blankTransfer,
  onTransferFields,
  toTransferBody,
  transferLineOf,
  transferQuantity,
  transferSchema,
  type TransferValues,
} from './transferSchema'

/**
 * Sending goods from the active branch (it follows the switcher: the header, the destinations and the check against
 * sending to itself all use the live one). A scan adds a line, a repeat scan one more on it.
 */
export function useTransferForm() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const branchId = useActiveBranch()
  const form = useForm<TransferValues>({
    resolver: zodResolver(transferSchema(t, branchId)),
    defaultValues: blankTransfer(),
  })
  const lines = useFieldArray({ control: form.control, name: 'lines' })
  const saved = useRef(false)
  // A second press before the first request started (validation is async) must not send twice.
  const inFlight = useRef(false)
  const [scanning, setScanning] = useState(false)
  const send = useSendTransfer()

  const add = (variant: VariantLookup) => {
    const index = form.getValues('lines').findIndex((line) => line.variant_id === variant.id)
    if (index < 0) {
      lines.append(transferLineOf(variant), { shouldFocus: false })
      form.clearErrors('lines')
      return
    }
    const now = transferQuantity(form.getValues(`lines.${index}.quantity`)) ?? 0
    form.setValue(`lines.${index}.quantity`, String(now + 1), { shouldDirty: true })
    form.clearErrors(`lines.${index}.quantity`)
  }

  const submitValues = (values: TransferValues) => {
    if (scanning || inFlight.current || branchId === null) return
    inFlight.current = true
    send.mutate(
      { body: toTransferBody(values), branchId },
      {
        onSuccess: ({ data }) => {
          saved.current = true
          toast.success(t('transfers.form.sent', { number: `\u2066${data.number}\u2069` }))
          void navigate(transferPath(data.id), { replace: true })
        },
        onError: (error) => {
          const rest = applyServerErrors(form, onTransferFields(error))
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
    submit: (event: FormEvent) => void form.handleSubmit(submitValues)(event),
    setScanning,
    busy: send.isPending || scanning,
    saved,
  }
}
