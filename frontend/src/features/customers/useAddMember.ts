import { zodResolver } from '@hookform/resolvers/zod'
import type { TFunction } from 'i18next'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'

import { applyServerErrors } from '@/api/errors'
import { ApiError } from '@/api/http'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { Relationship } from './api'
import { useAddNewFamilyMember } from './hooks'
import { useAttachFamilyMember } from './pageHooks'

export type MemberMode = 'new' | 'existing'

const memberSchema = (t: TFunction, mode: MemberMode) => {
  const required = t('errors.required')
  return z.object({
    name: z
      .string()
      .trim()
      .max(120, t('errors.max', { max: 120 }))
      .refine((name) => mode === 'existing' || name.length >= 2, t('errors.min', { min: 2 })),
    mobile: z
      .string()
      .trim()
      .max(64, t('errors.max', { max: 64 })),
    customer_id: z.string().refine((id) => mode === 'new' || id !== '', required),
    relationship: z.string().min(1, required),
  })
}

export type MemberValues = z.input<ReturnType<typeof memberSchema>>

const DEFAULTS: MemberValues = { name: '', mobile: '', customer_id: '', relationship: '' }

/** Whether the refusal is "already in another family", which asks to move them instead. */
const inAnotherFamily = (error: Error) =>
  error instanceof ApiError && error.errors.customer_id?.some((entry) => entry.code === 'already_in_family') === true

/**
 * The add-member form: a new customer straight into the family, or an existing one, who is moved from another family
 * only once the person confirms (`already_in_family` → `moving`).
 */
export function useAddMember(customerId: string, onDone: () => void) {
  const { t } = useTranslation()
  // Read once: the write goes to the branch the dialog was opened in.
  const branchId = useActiveBranch()
  const [mode, setMode] = useState<MemberMode>('new')
  const [moving, setMoving] = useState(false)
  const form = useForm<MemberValues>({ resolver: zodResolver(memberSchema(t, mode)), defaultValues: DEFAULTS })

  const onError = (error: Error) => {
    if (inAnotherFamily(error)) {
      setMoving(true)
      return
    }
    const rest = applyServerErrors(form, error)
    if (rest) toast.error(rest)
  }
  const create = useAddNewFamilyMember(onError)
  const attach = useAttachFamilyMember(onError)
  const pending = create.isPending || attach.isPending
  const busy = pending && !(create.isPaused || attach.isPaused)

  const send = (move: boolean) =>
    form.handleSubmit((values) => {
      if (pending || branchId === null) return
      const relationship = values.relationship as Relationship
      if (mode === 'existing') {
        attach.mutate({ customerId, memberId: values.customer_id, relationship, move, branchId }, { onSuccess: onDone })
        return
      }
      const input = {
        name: values.name.trim(),
        mobile: values.mobile.trim() || null,
        mobile_alt: null,
        gender: null,
        notes: null,
        whatsapp_opt_in: false,
        relationship,
      }
      create.mutate({ holderId: customerId, input, branchId }, { onSuccess: onDone })
    })

  const switchMode = (next: MemberMode) => {
    setMode(next)
    setMoving(false)
    form.clearErrors()
  }

  return { form, mode, switchMode, moving, setMoving, pending, busy, submit: send(false), move: send(true) }
}
