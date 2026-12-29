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

type Props = {
  number: string
  busy: boolean
  onVoid: (reason: string) => void
  onClose: () => void
  returnFocus: HTMLElement | null
}

/**
 * Voiding a posted receipt takes a reason: its stock goes back out and the supplier is owed it no longer; payments on
 * it go back to the account. Stays open while saving; the page shows a refusal (on the line it names).
 */
export function VoidReceiptDialog({ number, busy, onVoid, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const schema = z.object({
    reason: z
      .string()
      .trim()
      .min(1, t('errors.required'))
      .max(500, t('errors.max', { max: 500 })),
  })
  const form = useForm<z.input<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { reason: '' } })
  const submit = form.handleSubmit(({ reason }) => !busy && onVoid(reason.trim()))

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
            <DialogTitle>{t('purchases.view.voidTitle', { number: `\u2066${number}\u2069` })}</DialogTitle>
            <DialogDescription>{t('purchases.view.voidBody')}</DialogDescription>
          </DialogHeader>
          <Field label={t('purchases.view.reason')} required error={form.formState.errors.reason?.message}>
            {(control) => (
              <Textarea {...control} {...form.register('reason')} rows={2} placeholder={t('placeholders.voidReason')} />
            )}
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => !busy && onClose()}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="destructive" aria-disabled={busy || undefined} loading={busy}>
              {t('purchases.view.void')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
