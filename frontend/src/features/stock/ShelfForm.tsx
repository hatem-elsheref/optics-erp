import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { FormSection, FormSheet, FormSheetCancel } from '@/components/FormSheet'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useActiveBranch } from '@/lib/useActiveBranch'
import { isolatedName } from '@/lib/variants'

import type { ShelfBody, StockRow } from './api'
import { useSetShelf } from './hooks'
import { shelfSchema } from './shelfSchema'

type Props = { row: StockRow; onClose: () => void; returnFocus: HTMLElement | null }

/** The branch's shelf and reorder point for one variant. Mounted only while open; sends only what changed. */
export function ShelfForm({ row, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  // Read once: the row is this branch's.
  const branchId = useActiveBranch()
  const save = useSetShelf()
  const form = useForm({
    resolver: zodResolver(shelfSchema(t)),
    defaultValues: { location: row.location ?? '', reorder_point: row.branch_reorder_point?.toString() ?? '' },
  })
  const { errors, dirtyFields } = form.formState
  const busy = save.isPending && !save.isPaused

  const submit = form.handleSubmit((values) => {
    if (save.isPending || branchId === null) return
    const body: ShelfBody = {
      ...(dirtyFields.location ? { location: values.location || null } : {}),
      ...(dirtyFields.reorder_point
        ? { reorder_point: values.reorder_point === '' ? null : Number(values.reorder_point) }
        : {}),
    }
    if (Object.keys(body).length === 0) return onClose()
    save.mutate(
      { variantId: row.variant.id, body, branchId },
      {
        onSuccess: onClose,
        onError: (error) => {
          const rest = applyServerErrors(form, error)
          if (rest) toast.error(rest)
        },
      },
    )
  })

  return (
    <FormSheet
      title={t('stock.editShelf')}
      description={`${row.product.name} ${isolatedName(row.variant, row.product.kind, row.variant.sku)}`}
      busy={busy}
      dirty={form.formState.isDirty && !busy}
      returnFocus={returnFocus}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <FormSheetCancel>{t('common.cancel')}</FormSheetCancel>
          <Button type="submit" aria-disabled={save.isPending || undefined}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <FormSection title={t('stock.location')}>
        <Field label={t('stock.location')} error={errors.location?.message}>
          {(control) => <Input {...control} {...form.register('location')} placeholder={t('placeholders.shelf')} />}
        </Field>
        <Field
          label={t('catalog.reorderPoint')}
          hint={errors.reorder_point ? undefined : t('stock.reorderHint')}
          error={errors.reorder_point?.message}
        >
          {(control) => (
            <Input
              {...control}
              {...form.register('reorder_point')}
              placeholder={t('placeholders.reorderPoint')}
              inputMode="numeric"
              dir="ltr"
            />
          )}
        </Field>
      </FormSection>
    </FormSheet>
  )
}
