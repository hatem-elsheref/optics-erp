import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'

import type { BrandRef } from './api'
import { BrandField } from './BrandField'
import type { ProductFormValues } from './schema'

/** Brand, name, price (with VAT), VAT rate, tax code, reorder point, description. */
export function BasicsFields({ brand }: { brand: BrandRef | null }) {
  const { t } = useTranslation()
  const form = useFormContext<ProductFormValues>()
  const kind = useWatch({ control: form.control, name: 'kind' })
  const errors = form.formState.errors
  const per = kind === 'spectacle_lens' ? 'perPair' : kind === 'contact_lens' ? 'perBox' : null

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label={t('catalog.name')} error={errors.name?.message} required className="sm:col-span-2">
        {(control) => (
          <Input {...control} {...form.register('name')} maxLength={120} placeholder={t('placeholders.productName')} />
        )}
      </Field>
      <BrandField current={brand} />
      <Field
        label={t('catalog.price')}
        hint={per ? `${t('catalog.inclVat')} · ${t(`catalog.${per}`)}` : t('catalog.inclVat')}
        error={errors.price?.message}
        required
      >
        {(control) => (
          <Input
            {...control}
            {...form.register('price')}
            dir="ltr"
            inputMode="decimal"
            className="text-start"
            placeholder={t('placeholders.price')}
          />
        )}
      </Field>
      <Field label={t('catalog.vatRate')} error={errors.vat_rate?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('vat_rate')}
            dir="ltr"
            inputMode="decimal"
            className="text-start"
            placeholder={t('placeholders.vatRate')}
          />
        )}
      </Field>
      <Field label={t('catalog.reorderPoint')} error={errors.reorder_point?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('reorder_point')}
            dir="ltr"
            inputMode="numeric"
            className="text-start"
            placeholder={t('placeholders.reorderPoint')}
          />
        )}
      </Field>
      <Field label={t('catalog.etaCode')} error={errors.eta_item_code?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('eta_item_code')}
            dir="ltr"
            maxLength={100}
            className="text-start"
            placeholder={t('placeholders.etaCode')}
          />
        )}
      </Field>
      <Field
        label={t('catalog.form.description')}
        error={errors.description?.message}
        className="sm:col-span-2 lg:col-span-4"
      >
        {(control) => (
          <Textarea
            {...control}
            {...form.register('description')}
            maxLength={2000}
            placeholder={t('placeholders.description')}
          />
        )}
      </Field>
    </div>
  )
}
