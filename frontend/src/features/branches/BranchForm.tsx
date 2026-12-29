import { MapPinIcon, PhoneIcon } from 'lucide-react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { ApiError } from '@/api/http'
import { FormSection, FormSheet, FormSheetCancel } from '@/components/FormSheet'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { BRANCH_KINDS } from '@/lib/branches'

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

/** The add and edit sheet. Mounted only while open, so every opening starts from the branch given. */
export function BranchForm({ branch, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const [codeLocked, setCodeLocked] = useState(false)
  const form = useForm({
    resolver: zodResolver(branchSchema(t)),
    defaultValues: {
      code: branch?.code ?? '',
      name: branch?.name ?? '',
      kind: branch?.kind ?? 'shop',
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

  const submit = form.handleSubmit(({ phone, address, ...values }) => {
    if (save.isPending) return
    save.mutate({ ...values, phone: phone || null, address: address || null }, { onSuccess: onClose })
  })

  return (
    <FormSheet
      title={t(branch ? 'branches.edit' : 'branches.add')}
      description={branch ? branch.name : t('branches.addHint')}
      busy={busy}
      dirty={form.formState.isDirty && !busy}
      returnFocus={returnFocus}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <FormSheetCancel>{t('common.cancel')}</FormSheetCancel>
          <Button type="submit" aria-disabled={save.isPending || undefined}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <FormSection title={t('branches.identity')}>
        <Field
          label={t('branches.code')}
          required
          hint={errors.code ? undefined : codeLocked ? t('errors.code_locked') : t('branches.codeHint')}
          error={errors.code?.message}
        >
          {(control) => (
            <Input
              {...control}
              {...form.register('code')}
              placeholder={t('placeholders.branchCode')}
              dir="ltr"
              disabled={codeLocked}
            />
          )}
        </Field>
        <Field label={t('branches.name')} required error={errors.name?.message}>
          {(control) => <Input {...control} {...form.register('name')} placeholder={t('placeholders.branchName')} />}
        </Field>
        <Field label={t('branches.kind')} hint={t('branches.kindHint')} error={errors.kind?.message}>
          {(control) => (
            <Controller
              control={form.control}
              name="kind"
              render={({ field }) => (
                <div {...control}>
                  <Segmented
                    label={t('branches.kind')}
                    value={field.value}
                    onChange={field.onChange}
                    options={BRANCH_KINDS.map((kind) => ({ value: kind, label: t(`branches.kinds.${kind}`) }))}
                  />
                </div>
              )}
            />
          )}
        </Field>
      </FormSection>
      <FormSection title={t('branches.contact')}>
        <Field label={t('branches.phone')} error={errors.phone?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('phone')}
              icon={PhoneIcon}
              placeholder={t('placeholders.branchPhone')}
              type="tel"
              dir="ltr"
            />
          )}
        </Field>
        <Field label={t('branches.address')} error={errors.address?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('address')}
              icon={MapPinIcon}
              placeholder={t('placeholders.address')}
            />
          )}
        </Field>
      </FormSection>
    </FormSheet>
  )
}
