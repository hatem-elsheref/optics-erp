import { CircleAlertIcon, ReceiptIcon } from 'lucide-react'
import { Controller, useWatch, type UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormSection } from '@/components/FormSheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { RowsSkeleton } from '@/components/ui/skeleton'
import { addMoney, formatMoney } from '@/lib/money'
import type { ReceiptRow } from '@/lib/suppliers'
import { dayLabel } from '@/lib/time'
import { cn } from '@/lib/utils'

import { Money, ReceiptStateBadge } from './Money'
import { MODES, typedMoney, type PaymentValues } from './paymentSchema'

type Props = { form: UseFormReturn<PaymentValues>; receipts: ReceiptRow[] | undefined }

/** Oldest first, picked receipts, or an advance; picking shows each open receipt with what is left on it. */
export function PaymentPicks({ form, receipts }: Props) {
  const { t, i18n } = useTranslation()
  const [mode, rows, amount] = useWatch({ control: form.control, name: ['mode', 'allocations', 'amount'] })
  const { errors } = form.formState
  const sum = rows.reduce((total, row) => addMoney(total, typedMoney(row.amount) || '0') ?? total, '0.00')

  return (
    <FormSection title={t('suppliers.payment.onWhat')}>
      <Controller
        control={form.control}
        name="mode"
        render={({ field }) => (
          <Segmented
            label={t('suppliers.payment.mode')}
            value={field.value}
            onChange={(next) => {
              field.onChange(next)
              form.clearErrors(['picks', 'allocations'])
            }}
            options={MODES.map((value) => ({ value, label: t(`suppliers.payment.modes.${value}`) }))}
            className="self-start"
          />
        )}
      />
      <p className="text-xs text-muted-foreground">{t(`suppliers.payment.modeHints.${mode}`)}</p>
      {mode === 'pick' && !receipts && <RowsSkeleton rows={2} />}
      {mode === 'pick' && receipts?.length === 0 && (
        <p className="rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          {t('suppliers.payment.noReceipts')}
        </p>
      )}
      {mode === 'pick' && receipts && receipts.length > 0 && (
        <ul className="flex flex-col divide-y rounded-xl border">
          {receipts.map((receipt, index) => {
            const error = errors.allocations?.[index]?.amount?.message
            const id = `pick-${receipt.id}`
            return (
              <li key={receipt.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5">
                <ReceiptIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <div className="flex min-w-0 flex-1 flex-col leading-tight">
                  <span className="flex flex-wrap items-center gap-2">
                    <span dir="ltr" className="font-mono text-xs">
                      {receipt.number}
                    </span>
                    <ReceiptStateBadge receipt={receipt} />
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {dayLabel(i18n.language, receipt.received_on)} · {receipt.branch.name}
                  </span>
                </div>
                <div className="flex flex-col items-end leading-tight">
                  <Money value={receipt.left} className="text-sm font-medium" />
                  <span className="text-xs text-muted-foreground">{t('suppliers.receipts.left')}</span>
                </div>
                <div className="flex w-full items-start gap-1.5 sm:w-44">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <label htmlFor={id} className="sr-only">
                      {t('suppliers.payment.payFor', { number: receipt.number })}
                    </label>
                    <Input
                      id={id}
                      {...form.register(`allocations.${index}.amount`)}
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? `${id}-error` : undefined}
                      inputMode="decimal"
                      dir="ltr"
                      className="h-9"
                      placeholder={t('placeholders.pickAmount', { left: formatMoney(receipt.left) })}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 shrink-0"
                    aria-label={t('suppliers.payment.fillFor', { number: receipt.number })}
                    onClick={() => form.setValue(`allocations.${index}.amount`, receipt.left, { shouldDirty: true })}
                  >
                    {t('suppliers.payment.fill')}
                  </Button>
                </div>
                {error && (
                  <p
                    id={`${id}-error`}
                    className="flex w-full items-start gap-1.5 text-xs font-medium text-destructive"
                  >
                    <CircleAlertIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                    {error}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {mode === 'pick' && receipts && receipts.length > 0 && (
        <output className={cn('text-sm', errors.picks ? 'text-destructive' : 'text-muted-foreground')}>
          {t('suppliers.payment.picked', {
            picked: `\u2066${formatMoney(sum)}\u2069`,
            amount: `\u2066${formatMoney(typedMoney(amount) || '0')}\u2069`,
          })}
        </output>
      )}
      {errors.picks?.message && (
        <p role="alert" className="flex items-start gap-1.5 text-xs font-medium text-destructive">
          <CircleAlertIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          {errors.picks.message}
        </p>
      )}
    </FormSection>
  )
}
