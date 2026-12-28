import { CopyPlusIcon, PlusIcon } from 'lucide-react'
import { useFieldArray, useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { emptyRow, newColourRows, type ProductFormValues } from './schema'
import { VariantRowFields } from './VariantRowFields'

/** New colours and sizes of a frame, a row each. "Add colour" repeats the sizes. */
export function VariantsEditor() {
  const { t } = useTranslation()
  const form = useFormContext<ProductFormValues>()
  const rows = useFieldArray({ control: form.control, name: 'variants' })

  /** A scanner ends a barcode with Enter: on to the next row's, never saving the page. */
  const nextBarcode = (i: number) => {
    if (i + 1 < rows.fields.length) form.setFocus(`variants.${i + 1}.barcode`)
  }

  return (
    <div className="flex flex-col gap-3">
      {rows.fields.map((field, i) => (
        <VariantRowFields key={field.id} index={i} onRemove={() => rows.remove(i)} onScanned={() => nextBarcode(i)} />
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => rows.append(emptyRow())}>
          <PlusIcon aria-hidden />
          {t('catalog.form.addRow')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => rows.append(newColourRows(form.getValues('variants')))}
        >
          <CopyPlusIcon aria-hidden />
          {t('catalog.form.addColour')}
        </Button>
      </div>
    </div>
  )
}
