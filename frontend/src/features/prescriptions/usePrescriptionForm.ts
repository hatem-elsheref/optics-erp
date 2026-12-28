import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { PendingAttachment, Prescription } from './api'
import { useExaminers, useSavePrescription } from './hooks'
import { blankValues, onFormPaths, toPayload, valuesFrom } from './payload'
import { prescriptionSchema, type PrescriptionFormValues } from './schema'

export type After = 'page' | 'print'

/** Where to go once saved: the customer's history, or the new card's print page (which opens the print dialog). */
export const afterSave = (after: After, customerId: string, id: string) =>
  after === 'print' ? `/prescriptions/${id}/print?print=1` : `/customers/${customerId}?tab=prescriptions`

/**
 * The prescription form's state: values (blank, or the original's for a correction), the pending photos, the examiner
 * list of the branch read at render, and the save, which maps the server's `lines.<i>` errors back onto the grid.
 */
export function usePrescriptionForm({ customerId, original }: { customerId: string; original: Prescription | null }) {
  const { t } = useTranslation()
  const { me, can } = useAuth()
  const navigate = useNavigate()
  const branchId = useActiveBranch()
  const [defaults] = useState(() =>
    original ? valuesFrom(original) : blankValues(can('prescriptions.examine') ? 'in_shop' : 'external'),
  )
  const form = useForm<PrescriptionFormValues>({
    resolver: zodResolver(prescriptionSchema(t)),
    defaultValues: defaults,
  })
  const [photos, setPhotos] = useState<PendingAttachment[]>([])
  const examiners = useExaminers(branchId, true)
  const paths = useRef<string[]>([])
  const saved = useRef(false)
  const save = useSavePrescription((error) => {
    const rest = applyServerErrors(form, onFormPaths(error, paths.current))
    if (rest) toast.error(rest)
  })

  // Someone who examines records their own exams most of the time: they start as the examiner.
  useEffect(() => {
    if (original || !examiners.data || form.getValues('examiner_id') !== '') return
    if (examiners.data.some((person) => person.id === me.id)) form.resetField('examiner_id', { defaultValue: me.id })
  }, [examiners.data, original, form, me.id])

  const submit = (after: After) =>
    form.handleSubmit((values) => {
      if (save.isPending || branchId === null) return
      const payload = toPayload(
        values,
        photos.map((photo) => photo.id),
      )
      paths.current = payload.paths
      save.mutate(
        { customerId, correctsId: original?.id ?? null, input: payload.input, branchId },
        {
          onSuccess: ({ data }) => {
            saved.current = true
            void navigate(afterSave(after, customerId, data.id))
          },
        },
      )
    })

  return {
    form,
    photos,
    setPhotos,
    examiners: examiners.data,
    submit,
    busy: save.isPending,
    branchId,
    /** Unsaved work: leaving asks first (`LeaveGuard` lets the move after a save through, by `saved`). */
    dirty: form.formState.isDirty || photos.length > 0,
    saved,
  }
}
