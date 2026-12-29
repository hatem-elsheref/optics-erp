import { zodResolver } from '@hookform/resolvers/zod'
import { ScaleIcon } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'

import { applyServerErrors } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { compareMoney } from '@/lib/money'
import { cairoToday } from '@/lib/time'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { Supplier } from './api'
import { useOpeningBalance } from './hooks'
import { typedMoney } from './paymentSchema'

type Props = { supplier: Supplier; onClose: () => void; returnFocus: HTMLElement | null }

/** Signed, two places, not zero (`OpeningBalanceRequest`). */
const SIGNED = /^-?\d{1,12}(\.\d{1,2})?$/

/** The supplier's opening balance, set once (`opening_already_set` lands under the amount). Stays open while saving. */
export function OpeningBalanceDialog({ supplier, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const branchId = useActiveBranch()
  const schema = z.object({
    amount: z
      .string()
      .transform(typedMoney)
      .pipe(
        z
          .string()
          .min(1, t('errors.required'))
          .regex(SIGNED, t('errors.decimal', { decimal: 2 }))
          // After the regex, so the text is decimal; a zero in any spelling (0, -0.00) is refused.
          .refine((amount) => compareMoney(amount, '0') !== 0, t('errors.not_zero')),
      ),
    occurred_on: z.string().min(1, t('errors.required')),
  })
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { amount: '', occurred_on: cairoToday() },
  })
  const save = useOpeningBalance(supplier.id, (error) => {
    const rest = applyServerErrors(form, error)
    if (rest) toast.error(rest)
  })
  const busy = save.isPending && !save.isPaused

  const submit = form.handleSubmit((input) => {
    if (save.isPending || branchId === null) return
    save.mutate({ input, branchId }, { onSuccess: onClose })
  })

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (!returnFocus?.isConnected) return
          event.preventDefault()
          returnFocus.focus()
        }}
      >
        <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4" noValidate>
          <DialogHeader>
            <DialogTitle>{t('suppliers.opening.title')}</DialogTitle>
            <DialogDescription>{t('suppliers.opening.hint')}</DialogDescription>
          </DialogHeader>
          <Field
            label={t('suppliers.opening.amount')}
            hint={t('suppliers.opening.amountHint')}
            required
            error={form.formState.errors.amount?.message}
          >
            {(control) => (
              <Input
                {...control}
                {...form.register('amount')}
                icon={ScaleIcon}
                inputMode="decimal"
                dir="ltr"
                placeholder={t('placeholders.openingAmount')}
              />
            )}
          </Field>
          <Controller
            control={form.control}
            name="occurred_on"
            render={({ field, fieldState }) => (
              <Field label={t('suppliers.opening.date')} required error={fieldState.error?.message}>
                {(control) => (
                  <DatePicker {...control} {...field} max={cairoToday()} placeholder={t('placeholders.pickDate')} />
                )}
              </Field>
            )}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => !busy && onClose()}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" aria-disabled={save.isPending || undefined} loading={busy}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
