import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { ApiError } from '@/api/http'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

import type { Branch } from './api'
import { useSaveBranch } from './hooks'
import { branchSchema } from './schema'

type Props = {
  /** Absent: a new branch. */
  branch?: Branch
  onClose: () => void
  /** Where the focus goes back to. */
  returnFocus: HTMLElement | null
}

/** The add and edit dialog. Mounted only while open, so every opening starts from the branch given. */
export function BranchForm({ branch, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const [codeLocked, setCodeLocked] = useState(false)
  const form = useForm({
    resolver: zodResolver(branchSchema(t)),
    defaultValues: {
      code: branch?.code ?? '',
      name: branch?.name ?? '',
      phone: branch?.phone ?? '',
      address: branch?.address ?? '',
    },
  })
  const save = useSaveBranch(branch?.id, (error) => {
    const locked = error instanceof ApiError && error.errors.code?.some(({ code }) => code === 'code_locked')
    if (branch && locked) {
      // The old code is the only one the server will take now.
      form.setValue('code', branch.code)
      setCodeLocked(true)
    }
    const rest = applyServerErrors(form, error)
    if (rest) toast.error(rest)
    // The code input is about to be disabled and cannot keep the focus.
    if (locked) form.setFocus('name')
  })
  const { errors } = form.formState
  // Closing mid-save would lose the errors that may come back. A save paused for lack of a connection may wait long.
  const busy = save.isPending && !save.isPaused

  const submit = form.handleSubmit(({ phone, address, ...values }) =>
    save.mutate({ ...values, phone: phone || null, address: address || null }, { onSuccess: onClose }),
  )

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t(branch ? 'branches.edit' : 'branches.add')}</DialogTitle>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          <Field
            label={t('branches.code')}
            hint={codeLocked && !errors.code ? t('errors.code_locked') : undefined}
            error={errors.code?.message}
          >
            {(control) => <Input {...control} {...form.register('code')} dir="ltr" disabled={codeLocked} />}
          </Field>
          <Field label={t('branches.name')} error={errors.name?.message}>
            {(control) => <Input {...control} {...form.register('name')} />}
          </Field>
          <Field label={t('branches.phone')} error={errors.phone?.message}>
            {(control) => <Input {...control} {...form.register('phone')} type="tel" dir="ltr" />}
          </Field>
          <Field label={t('branches.address')} error={errors.address?.message}>
            {(control) => <Input {...control} {...form.register('address')} />}
          </Field>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
