import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState, type FormEvent } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'
import type { VariantLookup } from '@/lib/variants'

import { useRecordAdjustment } from './hooks'
import { adjustmentSchema, blankValues, lineOf, oneMore, toBody, type AdjustmentValues } from './schema'

export const adjustmentPath = (id: string) => `/stock/adjustments/${id}`

/** The adjustment form: its lines (one per variant), and the save in the branch chosen when it is pressed. */
export function useAdjustmentForm() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const navigate = useNavigate()
  const branchId = useActiveBranch()
  const seesCosts = can('costs.view')
  const form = useForm<AdjustmentValues>({
    resolver: zodResolver(adjustmentSchema(t, seesCosts)),
    defaultValues: blankValues(),
  })
  const lines = useFieldArray({ control: form.control, name: 'lines' })
  const save = useRecordAdjustment()
  const saved = useRef(false)
  // Scans still being looked up: a save now would leave them out.
  const [scanning, setScanning] = useState(false)

  /** A scan or a pick: one more on its line, else a new line. */
  const add = (variant: VariantLookup) => {
    const index = form.getValues('lines').findIndex((line) => line.variant_id === variant.id)
    if (index < 0) {
      lines.append(lineOf(variant), { shouldFocus: false })
      form.clearErrors('lines')
      return
    }
    form.setValue(`lines.${index}.quantity`, oneMore(form.getValues(`lines.${index}.quantity`)), { shouldDirty: true })
    form.clearErrors(`lines.${index}.quantity`)
  }

  const submit = (event: FormEvent) => {
    if (scanning) return event.preventDefault()
    void form.handleSubmit((values) => {
      if (save.isPending || branchId === null) return
      save.mutate(
        { body: toBody(values, seesCosts), branchId },
        {
          onSuccess: ({ data }) => {
            saved.current = true
            void navigate(adjustmentPath(data.id))
          },
          onError: (error) => {
            const rest = applyServerErrors(form, error)
            if (rest) toast.error(rest)
          },
        },
      )
    })(event)
  }

  return { form, lines, add, submit, setScanning, busy: save.isPending || scanning, saved, seesCosts }
}
