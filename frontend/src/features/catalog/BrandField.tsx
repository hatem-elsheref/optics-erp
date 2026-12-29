import { useRef, useState } from 'react'
import { Controller, useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Combobox } from '@/components/ui/combobox'
import { Field } from '@/components/ui/field'
import { useBrandsFor } from '@/lib/brands'

import type { BrandRef } from './api'
import { BrandFormSheet } from './BrandFormSheet'
import type { ProductFormValues } from './schema'
import { useBrandFollowsKind } from './useBrandFollowsKind'

/**
 * The brand, from those for the form's kind; a name not there yet opens a small form to add it, the kind already
 * ticked. `current` is the product's brand as saved, shown even when it is no longer for the kind.
 */
export function BrandField({ current }: { current: BrandRef | null }) {
  const { t } = useTranslation()
  const { control } = useFormContext<ProductFormValues>()
  const kind = useWatch({ control, name: 'kind' })
  const brands = useBrandsFor(kind)
  const input = useRef<HTMLInputElement | null>(null)
  const [adding, setAdding] = useState<{ name: string; done: (id: string | undefined) => void } | null>(null)
  const { cleared, dismiss } = useBrandFollowsKind()

  return (
    <Controller
      control={control}
      name="brand_id"
      render={({ field, fieldState }) => (
        <Field
          label={t('catalog.brand')}
          error={fieldState.error?.message}
          hint={cleared !== null ? t('catalog.brands.cleared', { name: cleared }) : undefined}
        >
          {(props) => (
            <>
              <Combobox
                {...props}
                ref={(element) => {
                  field.ref(element)
                  input.current = element
                }}
                value={field.value}
                onChange={(id) => {
                  dismiss()
                  field.onChange(id)
                }}
                clearable
                loading={brands.isFetching}
                placeholder={t('placeholders.brand')}
                options={(brands.data ?? []).map((brand) => ({ value: brand.id, label: brand.name }))}
                selected={
                  current && field.value === current.id ? { value: current.id, label: current.name } : undefined
                }
                create={
                  kind === ''
                    ? undefined
                    : {
                        label: (name) => t('catalog.form.brandCreate', { name }),
                        onCreate: (name) => new Promise<string | undefined>((done) => setAdding({ name, done })),
                      }
                }
              />
              {adding && kind !== '' && (
                <BrandFormSheet
                  name={adding.name}
                  kinds={[kind]}
                  returnFocus={() => input.current}
                  onSaved={(brand) => adding.done(brand.kinds.includes(kind) ? brand.id : undefined)}
                  onClose={() => {
                    adding.done(undefined)
                    setAdding(null)
                  }}
                />
              )}
            </>
          )}
        </Field>
      )}
    />
  )
}
