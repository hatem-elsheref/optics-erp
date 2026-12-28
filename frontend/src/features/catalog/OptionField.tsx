import { Controller, useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Field } from '@/components/ui/field'
import { Select } from '@/components/ui/select'

import type { ProductFormValues } from './schema'

type Name = 'material' | 'rim' | 'gender' | 'lens_design' | 'lens_index' | 'replacement'

type Props = { name: Name; label: string; options: { value: string; label: string }[] }

/** An optional fact of a product picked from a short list. */
export function OptionField({ name, label, options }: Props) {
  const { t } = useTranslation()
  const { control } = useFormContext<ProductFormValues>()
  const none = t('catalog.form.notSet')

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field label={label} error={fieldState.error?.message}>
          {(props) => (
            <Select
              {...props}
              ref={field.ref}
              value={field.value}
              onChange={field.onChange}
              placeholder={none}
              options={[{ value: '', label: none }, ...options]}
            />
          )}
        </Field>
      )}
    />
  )
}
