import { Controller, useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { MultiCombobox } from '@/components/ui/multi-combobox'
import { Segmented } from '@/components/ui/segmented'

import { OptionField } from './OptionField'
import {
  COATINGS,
  DESIGNS,
  GENDERS,
  INDEXES,
  isFrame,
  MATERIALS,
  REPLACEMENTS,
  RIMS,
  type ProductFormValues,
} from './schema'

function FrameFields() {
  const { t } = useTranslation()
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <OptionField
        name="material"
        label={t('catalog.material')}
        options={MATERIALS.map((value) => ({ value, label: t(`catalog.materials.${value}`) }))}
      />
      <OptionField
        name="rim"
        label={t('catalog.rim')}
        options={RIMS.map((value) => ({ value, label: t(`catalog.rims.${value}`) }))}
      />
      <OptionField
        name="gender"
        label={t('catalog.genderLabel')}
        options={GENDERS.map((value) => ({ value, label: t(`catalog.gender.${value}`) }))}
      />
    </div>
  )
}

/** `locked`: a product with variants cannot become one ordered from the lab. */
function LensFields({ locked }: { locked: boolean }) {
  const { t } = useTranslation()
  const { control } = useFormContext<ProductFormValues>()
  return (
    <div className="flex flex-col gap-4">
      <Controller
        control={control}
        name="stock_mode"
        render={({ field, fieldState }) => (
          <div className="flex flex-col items-start gap-1.5">
            <span className="text-sm font-medium">{t('catalog.stockMode')}</span>
            <Segmented
              label={t('catalog.stockMode')}
              value={field.value}
              onChange={field.onChange}
              options={[
                { value: 'stocked', label: t('catalog.stockModes.stocked') },
                { value: 'ordered', label: t('catalog.stockModes.ordered'), disabled: locked },
              ]}
            />
            {fieldState.error && <p className="text-xs font-medium text-destructive">{fieldState.error.message}</p>}
          </div>
        )}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <OptionField
          name="lens_design"
          label={t('catalog.lensDesign')}
          options={DESIGNS.map((value) => ({ value, label: t(`catalog.lensDesigns.${value}`) }))}
        />
        <OptionField
          name="lens_index"
          label={t('catalog.lensIndex')}
          options={INDEXES.map((value) => ({ value, label: value }))}
        />
        <Controller
          control={control}
          name="coatings"
          render={({ field, fieldState }) => (
            <Field label={t('catalog.coatings')} error={fieldState.error?.message}>
              {(props) => (
                <MultiCombobox
                  {...props}
                  ref={field.ref}
                  value={field.value}
                  onChange={field.onChange}
                  placeholder={t('placeholders.coatings')}
                  options={COATINGS.map((value) => ({ value, label: t(`catalog.coating.${value}`) }))}
                />
              )}
            </Field>
          )}
        />
      </div>
    </div>
  )
}

function ContactFields() {
  const { t } = useTranslation()
  const form = useFormContext<ProductFormValues>()
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <OptionField
        name="replacement"
        label={t('catalog.replacement')}
        options={REPLACEMENTS.map((value) => ({ value, label: t(`catalog.replacements.${value}`) }))}
      />
      <Field label={t('catalog.packSize')} error={form.formState.errors.pack_size?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('pack_size')}
            dir="ltr"
            inputMode="numeric"
            className="text-start"
            placeholder={t('placeholders.packSize')}
          />
        )}
      </Field>
    </div>
  )
}

/** The facts only this kind of product has. */
export function KindFields({ locked }: { locked: boolean }) {
  const kind = useWatch({ name: 'kind' }) as string
  if (isFrame(kind)) return <FrameFields />
  if (kind === 'spectacle_lens') return <LensFields locked={locked} />
  if (kind === 'contact_lens') return <ContactFields />
  return null
}
