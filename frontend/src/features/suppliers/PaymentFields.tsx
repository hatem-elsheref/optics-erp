import { BanknoteIcon, HashIcon, ReceiptTextIcon } from 'lucide-react'
import { Controller, useWatch, type UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormSection } from '@/components/FormSheet'
import { DatePicker } from '@/components/ui/date-picker'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { PAYMENT_METHODS } from '@/lib/suppliers'
import { cairoToday } from '@/lib/time'

import type { PaymentValues } from './paymentSchema'

type Props = { form: UseFormReturn<PaymentValues> }

/** How much, how and when; a cheque asks its number and due date (which may be later than today). */
export function PaymentFields({ form }: Props) {
  const { t } = useTranslation()
  const { errors } = form.formState
  const method = useWatch({ control: form.control, name: 'method' })

  return (
    <FormSection title={t('suppliers.payment.money')}>
      <Field label={t('suppliers.payment.amount')} required error={errors.amount?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('amount')}
            icon={BanknoteIcon}
            inputMode="decimal"
            dir="ltr"
            placeholder={t('placeholders.amount')}
          />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="method"
          render={({ field, fieldState }) => (
            <Field label={t('suppliers.payment.method')} required error={fieldState.error?.message}>
              {(control) => (
                <Select
                  {...control}
                  ref={field.ref}
                  value={field.value}
                  onChange={field.onChange}
                  options={PAYMENT_METHODS.map((value) => ({
                    value,
                    label: t(`suppliers.payments.methods.${value}`),
                  }))}
                />
              )}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="paid_on"
          render={({ field, fieldState }) => (
            <Field label={t('suppliers.payment.paidOn')} required error={fieldState.error?.message}>
              {(control) => (
                <DatePicker {...control} {...field} max={cairoToday()} placeholder={t('placeholders.pickDate')} />
              )}
            </Field>
          )}
        />
      </div>
      {method === 'cheque' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('suppliers.payment.chequeNo')} required error={errors.cheque_no?.message}>
            {(control) => (
              <Input
                {...control}
                {...form.register('cheque_no')}
                icon={HashIcon}
                dir="ltr"
                placeholder={t('placeholders.chequeNo')}
              />
            )}
          </Field>
          <Controller
            control={form.control}
            name="cheque_due_on"
            render={({ field, fieldState }) => (
              <Field label={t('suppliers.payment.chequeDue')} required error={fieldState.error?.message}>
                {(control) => <DatePicker {...control} {...field} placeholder={t('placeholders.pickDate')} />}
              </Field>
            )}
          />
        </div>
      )}
      <Field label={t('suppliers.payment.reference')} error={errors.reference?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('reference')}
            icon={ReceiptTextIcon}
            placeholder={t('placeholders.paymentReference')}
          />
        )}
      </Field>
      <Field label={t('suppliers.payment.note')} error={errors.note?.message}>
        {(control) => (
          <Textarea {...control} {...form.register('note')} rows={2} placeholder={t('placeholders.paymentNote')} />
        )}
      </Field>
    </FormSection>
  )
}
