import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'

import { applyServerErrors } from '@/api/errors'
import { FormSheet, FormSheetCancel } from '@/components/FormSheet'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { normaliseScan } from '@/lib/barcode'
import { asAscii } from '@/lib/optical'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { Variant, VariantChange } from './api'
import { useUpdateVariant } from './hooks'

type Props = {
  variant: Variant
  name: string
  onClose: () => void
  /** Where the focus goes back to. */
  returnFocus: HTMLElement
}

/** A variant's own price, reorder point and barcode; only what changed is sent. */
export function VariantSheet({ variant, name, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const branchId = useActiveBranch()
  const invalid = t('errors.invalid')
  const schema = z.object({
    price: z.string().refine((v) => v.trim() === '' || /^\d{1,12}(\.\d{1,2})?$/.test(asAscii(v)), invalid),
    reorder_point: z
      .string()
      .refine((v) => v.trim() === '' || (/^\d+$/.test(asAscii(v)) && Number(asAscii(v)) <= 1_000_000), invalid),
    barcode: z.string().refine((v) => v.trim() === '' || normaliseScan(v) !== null, invalid),
  })
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      price: variant.price_override ?? '',
      reorder_point: String(variant.reorder_point ?? ''),
      barcode: variant.barcode ?? '',
    },
  })
  const save = useUpdateVariant({ handlesError: true })
  const { errors, dirtyFields, isDirty } = form.formState

  const submit = form.handleSubmit((values) => {
    if (save.isPending || branchId === null) return
    const change: VariantChange = {}
    if (dirtyFields.price) change.price = values.price.trim() ? asAscii(values.price) : null
    if (dirtyFields.reorder_point) {
      change.reorder_point = values.reorder_point.trim() ? Number(asAscii(values.reorder_point)) : null
    }
    if (dirtyFields.barcode) change.barcode = values.barcode.trim() ? normaliseScan(values.barcode) : null
    if (Object.keys(change).length === 0) return onClose()
    save.mutate(
      { id: variant.id, change, branchId },
      {
        onSuccess: onClose,
        onError: (error) => {
          const rest = applyServerErrors(form, error)
          if (rest) toast.error(rest)
        },
      },
    )
  })

  const fields = [
    { name: 'price', label: t('catalog.form.priceOverride'), placeholder: t('placeholders.priceOverride') },
    { name: 'reorder_point', label: t('catalog.reorderPoint'), placeholder: t('placeholders.reorderPoint') },
    { name: 'barcode', label: t('catalog.variants.barcode'), placeholder: t('placeholders.barcode') },
  ] as const

  return (
    <FormSheet
      title={t('catalog.variants.editTitle', { name })}
      description={t('catalog.variants.editHint')}
      onClose={onClose}
      busy={save.isPending}
      dirty={isDirty && !save.isPending}
      returnFocus={returnFocus}
      onSubmit={submit}
      footer={
        <>
          <FormSheetCancel>{t('common.cancel')}</FormSheetCancel>
          <Button type="submit" loading={save.isPending} aria-disabled={save.isPending || undefined}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      {fields.map((field) => (
        <Field key={field.name} label={field.label} error={errors[field.name]?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register(field.name)}
              dir="ltr"
              inputMode={field.name === 'price' ? 'decimal' : 'numeric'}
              className="text-start"
              placeholder={field.placeholder}
            />
          )}
        </Field>
      ))}
    </FormSheet>
  )
}
