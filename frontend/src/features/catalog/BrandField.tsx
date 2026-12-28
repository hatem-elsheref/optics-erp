import { Controller, useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Combobox } from '@/components/ui/combobox'
import { Field } from '@/components/ui/field'
import { useAllBrands } from '@/lib/brands'
import { useActiveBranch } from '@/lib/useActiveBranch'

import { useCreateBrand } from './hooks'
import type { ProductFormValues } from './schema'

/** The brand, searched; a name not there yet can be added from the list. */
export function BrandField() {
  const { t } = useTranslation()
  const { control } = useFormContext<ProductFormValues>()
  const branchId = useActiveBranch()
  const brands = useAllBrands()
  const create = useCreateBrand()

  return (
    <Controller
      control={control}
      name="brand_id"
      render={({ field, fieldState }) => (
        <Field label={t('catalog.brand')} error={fieldState.error?.message}>
          {(props) => (
            <Combobox
              {...props}
              ref={field.ref}
              value={field.value}
              onChange={field.onChange}
              clearable
              loading={create.isPending}
              placeholder={t('placeholders.brand')}
              options={(brands.data ?? []).map((brand) => ({ value: brand.id, label: brand.name }))}
              create={{
                label: (name) => t('catalog.form.brandCreate', { name }),
                // A refused name toasts by itself; the field stays as it was.
                onCreate: async (name) => {
                  if (branchId === null) return
                  try {
                    return (await create.mutateAsync({ name, branchId })).id
                  } catch {
                    return
                  }
                },
              }}
            />
          )}
        </Field>
      )}
    />
  )
}
