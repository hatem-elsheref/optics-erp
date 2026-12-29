import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Textarea } from '@/components/ui/input'
import { useActiveBranch } from '@/lib/useActiveBranch'

import { useVoidPayment } from './accountHooks'
import type { Payment } from './api'

type Props = { payment: Payment; onClose: () => void; returnFocus: HTMLElement | null }

/** Voiding a payment takes a reason and cannot be undone; it stays open while saving. Refusals toast by themselves. */
export function VoidPaymentDialog({ payment, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const branchId = useActiveBranch()
  const schema = z.object({
    reason: z
      .string()
      .trim()
      .min(1, t('errors.required'))
      .max(500, t('errors.max', { max: 500 })),
  })
  const form = useForm<z.input<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { reason: '' } })
  const voiding = useVoidPayment()
  const busy = voiding.isPending && !voiding.isPaused

  const submit = form.handleSubmit(({ reason }) => {
    if (voiding.isPending || branchId === null) return
    voiding.mutate({ id: payment.id, reason: reason.trim(), branchId }, { onSettled: onClose })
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
            <DialogTitle>{t('suppliers.payments.voidTitle', { number: `\u2066${payment.number}\u2069` })}</DialogTitle>
            <DialogDescription>{t('suppliers.payments.voidBody')}</DialogDescription>
          </DialogHeader>
          <Field label={t('suppliers.payments.reason')} required error={form.formState.errors.reason?.message}>
            {(control) => (
              <Textarea {...control} {...form.register('reason')} rows={2} placeholder={t('placeholders.voidReason')} />
            )}
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => !busy && onClose()}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="destructive" aria-disabled={voiding.isPending || undefined} loading={busy}>
              {t('suppliers.payments.void')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
