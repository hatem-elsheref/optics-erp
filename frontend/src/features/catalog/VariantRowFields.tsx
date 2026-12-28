import { Trash2Icon } from 'lucide-react'
import { useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

import type { ProductFormValues, RowField } from './schema'

const FIELDS: { name: RowField; label: string; placeholder: string; ltr?: boolean; numeric?: boolean }[] = [
  { name: 'color_name', label: 'colorName', placeholder: 'colorName' },
  { name: 'color_code', label: 'colorCode', placeholder: 'colorCode', ltr: true },
  { name: 'eye_size', label: 'eyeSize', placeholder: 'eyeSize', ltr: true, numeric: true },
  { name: 'bridge', label: 'bridge', placeholder: 'bridge', ltr: true, numeric: true },
  { name: 'temple', label: 'temple', placeholder: 'temple', ltr: true, numeric: true },
  { name: 'barcode', label: 'barcode', placeholder: 'barcode', ltr: true, numeric: true },
  { name: 'price', label: 'priceOverride', placeholder: 'priceOverride', ltr: true },
]

type Props = { index: number; onRemove: () => void; onScanned: () => void }

/** One new variant: colour, size, supplier barcode, own price. */
export function VariantRowFields({ index, onRemove, onScanned }: Props) {
  const { t } = useTranslation()
  const form = useFormContext<ProductFormValues>()
  const errors = form.formState.errors.variants?.[index]
  const name = t('catalog.form.row', { n: index + 1 })

  return (
    <fieldset aria-label={name} className="flex flex-col gap-2 rounded-xl border p-3">
      <div className="flex items-center justify-between gap-2">
        <span aria-hidden className="text-xs font-bold text-muted-foreground">
          {name}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t('catalog.form.removeRow', { n: index + 1 })}
          onClick={onRemove}
        >
          <Trash2Icon aria-hidden />
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {FIELDS.map((field) => (
          <Field
            key={field.name}
            label={
              field.name === 'barcode'
                ? t('catalog.variants.barcode')
                : t(`catalog.form.${field.label}` as 'catalog.form.colorName')
            }
            error={errors?.[field.name]?.message}
          >
            {(control) => (
              <Input
                {...control}
                {...form.register(`variants.${index}.${field.name}`)}
                dir={field.ltr ? 'ltr' : undefined}
                inputMode={field.numeric ? 'numeric' : undefined}
                className={field.ltr ? 'text-start' : undefined}
                placeholder={t(`placeholders.${field.placeholder}` as 'placeholders.colorName')}
                onKeyDown={
                  field.name === 'barcode'
                    ? (event) => {
                        if (event.key !== 'Enter') return
                        event.preventDefault()
                        onScanned()
                      }
                    : undefined
                }
              />
            )}
          </Field>
        ))}
      </div>
      {errors?.row?.message && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {errors.row.message}
        </p>
      )}
    </fieldset>
  )
}
