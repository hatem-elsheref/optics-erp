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

type Props = {
  name: string
  onConfirm: () => void
  onClose: () => void
  /** Where the focus goes back to. */
  returnFocus: HTMLElement
}

/** Closing a forgotten-password request without answering it, confirmed by name. */
export function DismissRequestDialog({ name, onConfirm, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (returnFocus.isConnected) returnFocus.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('users.dismissTitle', { name })}</DialogTitle>
          <DialogDescription>{t('users.dismissBody')}</DialogDescription>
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
            {t('users.dismiss')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
