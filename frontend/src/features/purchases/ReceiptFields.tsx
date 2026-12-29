import { Controller, useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Combobox } from '@/components/ui/combobox'
import { DatePicker } from '@/components/ui/date-picker'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { useAllSuppliers } from '@/lib/suppliers'
import { cairoToday } from '@/lib/time'

import type { Receipt } from './api'
import type { ReceiptValues } from './receiptSchema'

type Props = { draft: Receipt | null; onSupplier: () => void }

/** Who it is from, their invoice, when it came, a note. Archived suppliers are not offered (posting refuses them). */
export function ReceiptFields({ draft, onSupplier }: Props) {
  const { t } = useTranslation()
  const form = useFormContext<ReceiptValues>()
  const errors = form.formState.errors
  const suppliers = useAllSuppliers()
  const options = (suppliers.data ?? [])
    .filter((supplier) => supplier.archived_at === null)
    .map((supplier) => ({
      value: supplier.id,
      label: supplier.name,
      hint: supplier.code,
    }))
  // A draft's supplier archived since it was saved still shows by name.
  const kept = draft && !options.some((option) => option.value === draft.supplier.id) ? draft.supplier : null

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Controller
        control={form.control}
        name="supplier_id"
        render={({ field }) => (
          <Field label={t('purchases.form.supplier')} required error={errors.supplier_id?.message}>
            {(control) => (
              <Combobox
                {...control}
                value={field.value}
                onChange={(value) => {
                  field.onChange(value)
                  onSupplier()
                }}
                options={options}
                selected={kept ? { value: kept.id, label: kept.name, hint: kept.code } : undefined}
                loading={suppliers.isPending}
                placeholder={t('placeholders.purchaseSupplier')}
              />
            )}
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="received_on"
        render={({ field }) => (
          <Field label={t('purchases.form.receivedOn')} required error={errors.received_on?.message}>
            {(control) => <DatePicker {...control} {...field} max={cairoToday()} />}
          </Field>
        )}
      />
      <Field label={t('purchases.form.invoiceNo')} error={errors.supplier_invoice_no?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('supplier_invoice_no')}
            dir="ltr"
            autoComplete="off"
            maxLength={60}
            placeholder={t('placeholders.invoiceNo')}
          />
        )}
      </Field>
      <Controller
        control={form.control}
        name="supplier_invoice_date"
        render={({ field }) => (
          <Field label={t('purchases.form.invoiceDate')} error={errors.supplier_invoice_date?.message}>
            {(control) => <DatePicker {...control} {...field} max={cairoToday()} clearable />}
          </Field>
        )}
      />
      <Field label={t('purchases.form.note')} error={errors.note?.message} className="sm:col-span-2">
        {(control) => (
          <Textarea
            {...control}
            {...form.register('note')}
            rows={2}
            maxLength={2000}
            placeholder={t('placeholders.receiptNote')}
          />
        )}
      </Field>
    </div>
  )
}
