import { useId } from 'react'
import { Controller, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormSection } from '@/components/FormSheet'
import { DatePicker } from '@/components/ui/date-picker'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Segmented } from '@/components/ui/segmented'
import { Select } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { cairoToday } from '@/lib/time'

import type { CustomerFormApi } from './schema'

type Props = { form: CustomerFormApi }

/** Name, gender and the age-or-birth-date toggle. */
export function IdentityFields({ form }: Props) {
  const { t } = useTranslation()
  const { errors } = form.formState
  const mode = useWatch({ control: form.control, name: 'birth_mode' })

  return (
    <FormSection title={t('customers.identity')}>
      <Field label={t('customers.name')} required error={errors.name?.message}>
        {(control) => <Input {...control} {...form.register('name')} placeholder={t('placeholders.customerName')} />}
      </Field>
      <Controller
        control={form.control}
        name="gender"
        render={({ field, fieldState }) => (
          <Field label={t('customers.gender')} error={fieldState.error?.message}>
            {(control) => (
              <Select
                {...control}
                ref={field.ref}
                value={field.value}
                onChange={field.onChange}
                placeholder={t('customers.genderNone')}
                options={[
                  { value: '', label: t('customers.genderNone') },
                  { value: 'male', label: t('customers.male') },
                  { value: 'female', label: t('customers.female') },
                ]}
              />
            )}
          </Field>
        )}
      />
      <div className="flex flex-col gap-2">
        <Controller
          control={form.control}
          name="birth_mode"
          render={({ field }) => (
            <Segmented
              label={t('customers.birthBy')}
              value={field.value}
              onChange={field.onChange}
              options={[
                { value: 'age', label: t('customers.byAge') },
                { value: 'date', label: t('customers.byDate') },
              ]}
              className="self-start"
            />
          )}
        />
        {mode === 'age' ? (
          <Field label={t('customers.age')} hint={t('customers.ageHint')} error={errors.age?.message}>
            {(control) => (
              <Input
                {...control}
                {...form.register('age')}
                inputMode="numeric"
                dir="ltr"
                placeholder={t('placeholders.age')}
                className="max-w-40"
              />
            )}
          </Field>
        ) : (
          <Controller
            control={form.control}
            name="birth_date"
            render={({ field, fieldState }) => (
              <Field label={t('customers.birthDate')} error={fieldState.error?.message}>
                {(control) => (
                  <DatePicker
                    {...control}
                    {...field}
                    max={cairoToday()}
                    clearable
                    placeholder={t('placeholders.birthDate')}
                  />
                )}
              </Field>
            )}
          />
        )}
      </div>
    </FormSection>
  )
}

/** Notes and the WhatsApp opt-in. */
export function MoreFields({ form }: Props) {
  const { t } = useTranslation()
  const switchId = useId()
  const { errors } = form.formState

  return (
    <FormSection title={t('customers.more')}>
      <Field label={t('customers.notes')} error={errors.notes?.message}>
        {(control) => (
          <Textarea {...control} {...form.register('notes')} rows={3} placeholder={t('placeholders.customerNotes')} />
        )}
      </Field>
      <Controller
        control={form.control}
        name="whatsapp_opt_in"
        render={({ field }) => (
          <div className="flex items-center gap-3">
            <Switch
              id={switchId}
              checked={field.value}
              onCheckedChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
            />
            <Label htmlFor={switchId}>{t('customers.whatsapp')}</Label>
          </div>
        )}
      />
    </FormSection>
  )
}
