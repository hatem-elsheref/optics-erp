import { HospitalIcon, StethoscopeIcon } from 'lucide-react'
import { Controller, useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { DatePicker } from '@/components/ui/date-picker'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Select } from '@/components/ui/select'
import { cairoToday } from '@/lib/time'

import type { PrescriptionFormValues } from './schema'

type Props = { examiners: { id: string; name: string }[] | undefined }

/**
 * Who the prescription comes from. In-shop: the examiner (from this branch's list) and the exam date. Outside: the
 * doctor, clinic and the prescription's own date. Switching keeps what was typed for the other source but sends only
 * the chosen one's fields.
 */
export function SourceFields({ examiners }: Props) {
  const { t } = useTranslation()
  const { control, register, formState } = useFormContext<PrescriptionFormValues>()
  const source = useWatch<PrescriptionFormValues, 'source'>({ name: 'source' })
  const { errors } = formState
  const today = cairoToday()

  return (
    <div className="flex flex-col gap-4">
      <Controller
        control={control}
        name="source"
        render={({ field }) => (
          <Segmented
            label={t('prescriptions.form.source')}
            value={field.value}
            onChange={field.onChange}
            className="self-start"
            options={[
              { value: 'in_shop', label: t('prescriptions.form.inShop') },
              { value: 'external', label: t('prescriptions.form.external') },
            ]}
          />
        )}
      />
      {source === 'in_shop' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t('prescriptions.form.examiner')}
            required
            error={errors.examiner_id?.message}
            hint={examiners?.length === 0 ? t('prescriptions.form.noExaminers') : undefined}
          >
            {(controlProps) => (
              <Controller
                control={control}
                name="examiner_id"
                render={({ field }) => (
                  <Select
                    {...controlProps}
                    ref={field.ref}
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={t('prescriptions.form.examinerPlaceholder')}
                    options={(examiners ?? []).map((person) => ({ value: person.id, label: person.name }))}
                  />
                )}
              />
            )}
          </Field>
          <Field label={t('prescriptions.form.examinedOn')} error={errors.examined_on?.message}>
            {(controlProps) => (
              <Controller
                control={control}
                name="examined_on"
                render={({ field }) => (
                  <DatePicker
                    {...controlProps}
                    ref={field.ref}
                    value={field.value}
                    onChange={field.onChange}
                    max={today}
                    placeholder={t('prescriptions.form.datePlaceholder')}
                  />
                )}
              />
            )}
          </Field>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('prescriptions.form.doctor')} required error={errors.doctor_name?.message}>
            {(controlProps) => (
              <Input
                {...controlProps}
                {...register('doctor_name')}
                icon={StethoscopeIcon}
                maxLength={120}
                placeholder={t('prescriptions.form.doctorPlaceholder')}
              />
            )}
          </Field>
          <Field label={t('prescriptions.form.clinic')} error={errors.clinic_name?.message}>
            {(controlProps) => (
              <Input
                {...controlProps}
                {...register('clinic_name')}
                icon={HospitalIcon}
                maxLength={120}
                placeholder={t('prescriptions.form.clinicPlaceholder')}
              />
            )}
          </Field>
          <Field
            label={t('prescriptions.form.issuedOn')}
            hint={t('prescriptions.form.issuedHint')}
            error={errors.issued_on?.message}
          >
            {(controlProps) => (
              <Controller
                control={control}
                name="issued_on"
                render={({ field }) => (
                  <DatePicker
                    {...controlProps}
                    ref={field.ref}
                    value={field.value}
                    onChange={field.onChange}
                    max={today}
                    clearable
                    placeholder={t('prescriptions.form.datePlaceholder')}
                  />
                )}
              />
            )}
          </Field>
        </div>
      )}
    </div>
  )
}
