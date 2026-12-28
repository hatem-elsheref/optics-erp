import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { ApiError } from '@/api/http'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { PendingAttachment, Prescription } from './api'
import { useExaminers, useSavePrescription } from './hooks'
import { blankValues, onFormPaths, toPayload, valuesFrom } from './payload'
import { KINDS, prescriptionSchema, type Kind, type PrescriptionFormValues } from './schema'

export type After = 'page' | 'print'

/**
 * The values tab that holds the first refused field, by the page's order (glasses, with the binocular PD, before
 * contact lenses); undefined when no refused field is in a tab. `keys` are form paths or their first part.
 */
export function tabOf(keys: string[]): Kind | undefined {
  const roots = new Set(keys.map((key) => (key === 'pd_binocular' ? 'spectacle' : key.split('.')[0])))
  return KINDS.find((kind) => roots.has(kind))
}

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
  // A correction opens on the kind its original has: glasses if any, else contact lenses.
  const [tab, setTab] = useState<Kind>(() =>
    original && !original.lines.some((line) => line.kind === 'spectacle') && original.lines.length > 0
      ? 'contact'
      : 'spectacle',
  )
  // A refused save opens the tab with the first refused value: the other tab's fields are not even drawn.
  const showTabOf = (keys: string[]) => {
    const kind = tabOf(keys)
    if (kind) setTab(kind)
  }
  const save = useSavePrescription((error) => {
    const moved = onFormPaths(error, paths.current)
    const rest = applyServerErrors(form, moved)
    if (moved instanceof ApiError) showTabOf(Object.keys(moved.errors))
    if (rest) toast.error(rest)
  })

  // Someone who examines records their own exams most of the time: they start as the examiner.
  useEffect(() => {
    if (original || !examiners.data || form.getValues('examiner_id') !== '') return
    if (examiners.data.some((person) => person.id === me.id)) form.resetField('examiner_id', { defaultValue: me.id })
  }, [examiners.data, original, form, me.id])

  const submit = (after: After) =>
    form.handleSubmit(
      (values) => {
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
      },
      (errors) => showTabOf(Object.keys(errors)),
    )

  return {
    form,
    photos,
    setPhotos,
    examiners: examiners.data,
    submit,
    busy: save.isPending,
    /** The values tab shown (glasses or contact lenses). */
    tab,
    setTab,
    branchId,
    /** Unsaved work: leaving asks first (`LeaveGuard` lets the move after a save through, by `saved`). */
    dirty: form.formState.isDirty || photos.length > 0,
    saved,
  }
}
