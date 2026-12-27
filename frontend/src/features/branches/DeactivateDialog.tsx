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
import { useAuth } from '@/lib/session'

import type { Branch } from './api'

type Props = {
  branch: Branch
  onConfirm: () => void
  onClose: () => void
  /** Where the focus goes back to. */
  returnFocus: HTMLElement
}

export function DeactivateDialog({ branch, onConfirm, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const { can } = useAuth()

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('branches.deactivateTitle', { name: branch.name })}</DialogTitle>
          <DialogDescription>
            {t('branches.deactivateBody')}
            {!can('branches.all') && ` ${t('branches.deactivateNoReopen')}`}
          </DialogDescription>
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
            {t('branches.deactivate')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
