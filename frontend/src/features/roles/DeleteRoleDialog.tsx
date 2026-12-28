import { useTranslation } from 'react-i18next'

import { errorMessage } from '@/api/errors'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { roleLabel } from '@/lib/roles'

import type { Role } from './api'
import { useDeleteRole } from './hooks'

type Props = {
  role: Role
  onClose: () => void
  /** Asked when the dialog closes: where the focus goes. */
  returnFocus: () => HTMLElement | null
}

/** Asks before deleting, and stays open to say why it was refused. */
export function DeleteRoleDialog({ role, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const remove = useDeleteRole()
  const busy = remove.isPending && !remove.isPaused

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus()?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('roles.deleteTitle', { name: roleLabel(role, t) })}</DialogTitle>
          <DialogDescription>{t('roles.deleteBody')}</DialogDescription>
        </DialogHeader>
        {remove.isError && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {errorMessage(remove.error)}
          </p>
        )}
        {/* Cancel comes first, so it has the focus when the dialog opens. */}
        <DialogFooter>
          <Button variant="outline" aria-disabled={busy || undefined} onClick={() => void (busy || onClose())}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="destructive"
            aria-disabled={remove.isPending || undefined}
            onClick={() => void (remove.isPending || remove.mutate(role.id, { onSuccess: onClose }))}
          >
            {t('roles.delete')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
