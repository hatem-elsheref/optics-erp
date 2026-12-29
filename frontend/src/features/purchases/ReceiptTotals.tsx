import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Money } from '@/components/Money'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

import { totalsOf, type ReceiptValues } from './receiptSchema'

/** The invoice's sums: lines, less the header discount, plus tax (tax is not part of what the goods cost). */
export function ReceiptTotals() {
  const { t } = useTranslation()
  const form = useFormContext<ReceiptValues>()
  const [lines, discount, tax] = useWatch({ control: form.control, name: ['lines', 'discount', 'tax'] })
  const { subtotal, total } = totalsOf({ lines, discount, tax })
  const errors = form.formState.errors

  const amount = (name: 'discount' | 'tax', label: string) => (
    <Field label={label} error={errors[name]?.message}>
      {(control) => (
        <Input
          {...control}
          {...form.register(name)}
          dir="ltr"
          inputMode="decimal"
          autoComplete="off"
          placeholder={t(`placeholders.${name}`)}
          className="tabular-nums"
        />
      )}
    </Field>
  )

  return (
    <div className="flex flex-col gap-4 border-t pt-4 sm:ms-auto sm:w-80">
      <p className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted-foreground">{t('purchases.form.subtotal')}</span>
        <Money value={subtotal} />
      </p>
      {amount('discount', t('purchases.form.discount'))}
      {amount('tax', t('purchases.form.tax'))}
      <p className="flex items-baseline justify-between gap-3 border-t pt-3">
        <span className="font-medium">{t('purchases.form.total')}</span>
        <Money value={total} className="text-lg font-bold" />
      </p>
    </div>
  )
}
