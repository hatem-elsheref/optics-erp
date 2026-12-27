import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

import type { User } from './api'

type Props = {
  user: User
  onConfirm: () => void
  onClose: () => void
  /** Where the focus goes back to. */
  returnFocus: HTMLElement
}

export function DeactivateDialog({ user, onConfirm, onClose, returnFocus }: Props) {
  const { t } = useTranslation()

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('users.deactivateTitle', { name: user.name })}</DialogTitle>
          <DialogDescription>{t('users.deactivateBody')}</DialogDescription>
        </DialogHeader>
        {/* Cancel comes first, so it has the focus when the dialog opens. */}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              onConfirm()
              onClose()
            }}
          >
            {t('users.deactivate')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
