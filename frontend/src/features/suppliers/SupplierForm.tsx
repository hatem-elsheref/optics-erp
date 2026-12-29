import { zodResolver } from '@hookform/resolvers/zod'
import { BuildingIcon, FileDigitIcon, MapPinIcon, PhoneIcon } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { FormSection, FormSheet, FormSheetCancel } from '@/components/FormSheet'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { Supplier } from './api'
import { supplierPath } from './format'
import { useSaveSupplier } from './hooks'
import { defaultsOf, supplierSchema, toInput, type SupplierValues } from './schema'

type Props = {
  /** Absent: a new supplier, opened on their page once saved. */
  supplier?: Supplier
  /** What was typed in the list search. */
  name?: string
  onClose: () => void
  returnFocus: HTMLElement | null
}

/** The add and edit sheet. Mounted only while open. */
export function SupplierForm({ supplier, name, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  // Read once: the write goes to the branch the form was opened in.
  const branchId = useActiveBranch()
  const form = useForm<SupplierValues>({
    resolver: zodResolver(supplierSchema(t)),
    defaultValues: defaultsOf(supplier, name),
  })
  const save = useSaveSupplier(supplier?.id, (error) => {
    const rest = applyServerErrors(form, error)
    if (rest) toast.error(rest)
  })
  const busy = save.isPending && !save.isPaused
  const { errors } = form.formState

  const submit = form.handleSubmit((values) => {
    if (save.isPending || branchId === null) return
    save.mutate(
      { input: toInput(values), branchId },
      { onSuccess: ({ data }) => (supplier ? onClose() : void navigate(supplierPath(data))) },
    )
  })

  return (
    <FormSheet
      title={t(supplier ? 'suppliers.edit' : 'suppliers.add')}
      description={supplier ? supplier.name : t('suppliers.addHint')}
      busy={busy}
      dirty={form.formState.isDirty && !busy}
      returnFocus={returnFocus}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <FormSheetCancel>{t('common.cancel')}</FormSheetCancel>
          <Button type="submit" aria-disabled={save.isPending || undefined} loading={busy}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <FormSection title={t('suppliers.identity')}>
        <Field label={t('suppliers.name')} required error={errors.name?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('name')}
              icon={BuildingIcon}
              placeholder={t('placeholders.supplierName')}
            />
          )}
        </Field>
        <Field label={t('suppliers.taxId')} error={errors.tax_id?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('tax_id')}
              icon={FileDigitIcon}
              dir="ltr"
              placeholder={t('placeholders.taxId')}
            />
          )}
        </Field>
      </FormSection>
      <FormSection title={t('suppliers.contact')}>
        <Field label={t('suppliers.mobile')} error={errors.mobile?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('mobile')}
              icon={PhoneIcon}
              type="tel"
              dir="ltr"
              placeholder={t('placeholders.supplierPhone')}
            />
          )}
        </Field>
        <Field label={t('suppliers.phoneAlt')} error={errors.phone_alt?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('phone_alt')}
              icon={PhoneIcon}
              type="tel"
              dir="ltr"
              placeholder={t('placeholders.supplierAltPhone')}
            />
          )}
        </Field>
        <Field label={t('suppliers.address')} error={errors.address?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('address')}
              icon={MapPinIcon}
              placeholder={t('placeholders.supplierAddress')}
            />
          )}
        </Field>
      </FormSection>
      <FormSection title={t('suppliers.more')}>
        <Field label={t('suppliers.notes')} error={errors.notes?.message}>
          {(control) => (
            <Textarea {...control} {...form.register('notes')} rows={3} placeholder={t('placeholders.supplierNotes')} />
          )}
        </Field>
      </FormSection>
    </FormSheet>
  )
}
