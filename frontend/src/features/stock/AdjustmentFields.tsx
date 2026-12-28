import { Controller, useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { DatePicker } from '@/components/ui/date-picker'
import { Field } from '@/components/ui/field'
import { Textarea } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cairoToday } from '@/lib/time'

import { REASONS } from './api'
import { bringsIn, type AdjustmentValues } from './schema'

/** Why, when and a note. `opening` and `found` state a cost, so only who sees costs is offered them. */
export function AdjustmentFields({ seesCosts }: { seesCosts: boolean }) {
  const { t } = useTranslation()
  const form = useFormContext<AdjustmentValues>()
  const errors = form.formState.errors
  const reasons = REASONS.filter((reason) => seesCosts || !bringsIn(reason))

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Controller
        control={form.control}
        name="reason"
        render={({ field }) => (
          <Field
            label={t('adjustment.reason')}
            hint={t(`adjustment.hints.${field.value}`)}
            error={errors.reason?.message}
          >
            {(control) => (
              <Select
                {...control}
                aria-label={t('adjustment.reason')}
                value={field.value}
                onChange={(value) => {
                  field.onChange(value)
                  form.clearErrors('lines')
                }}
                options={reasons.map((value) => ({ value, label: t(`adjustment.reasons.${value}`) }))}
              />
            )}
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="adjusted_on"
        render={({ field }) => (
          <Field label={t('adjustment.date')} error={errors.adjusted_on?.message}>
            {(control) => <DatePicker {...control} {...field} max={cairoToday()} />}
          </Field>
        )}
      />
      <Field label={t('adjustment.note')} error={errors.note?.message} className="sm:col-span-2">
        {(control) => (
          <Textarea {...control} {...form.register('note')} maxLength={2000} placeholder={t('placeholders.note')} />
        )}
      </Field>
    </div>
  )
}
