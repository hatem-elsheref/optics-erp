import { zodResolver } from '@hookform/resolvers/zod'
import { UsersRoundIcon } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'

import { applyServerErrors } from '@/api/errors'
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
import { Input } from '@/components/ui/input'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { Family } from './api'
import { useRenameFamily } from './pageHooks'

type Props = { family: Family; onClose: () => void; returnFocus: HTMLElement | null }

/** Names the family (empty: known by the holder's name). Mounted only while open; stays open while saving. */
export function RenameFamilyDialog({ family, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  // Read once: the write goes to the branch the dialog was opened in.
  const branchId = useActiveBranch()
  const schema = z.object({
    name: z
      .string()
      .trim()
      .max(120, t('errors.max', { max: 120 })),
  })
  const form = useForm<z.input<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { name: family.name ?? '' },
  })
  const rename = useRenameFamily((error) => {
    const rest = applyServerErrors(form, error)
    if (rest) toast.error(rest)
  })
  const busy = rename.isPending && !rename.isPaused

  const submit = form.handleSubmit(({ name }) => {
    if (rename.isPending || branchId === null) return
    rename.mutate({ familyId: family.id, name: name.trim() || null, branchId }, { onSuccess: onClose })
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
            <DialogTitle>{t('customers.members.renameTitle')}</DialogTitle>
            <DialogDescription>{t('customers.members.familyNameHint')}</DialogDescription>
          </DialogHeader>
          <Field label={t('customers.members.familyName')} error={form.formState.errors.name?.message}>
            {(control) => (
              <Input
                {...control}
                {...form.register('name')}
                icon={UsersRoundIcon}
                placeholder={t('placeholders.familyName')}
              />
            )}
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => !busy && onClose()}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" aria-disabled={rename.isPending || undefined} loading={busy}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
