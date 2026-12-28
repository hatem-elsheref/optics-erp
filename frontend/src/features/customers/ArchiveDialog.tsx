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

/** Archiving is confirmed by name. Nothing is deleted, and restoring is one step. */
export function ArchiveDialog({ name, onConfirm, onClose, returnFocus }: Props) {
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
          <DialogTitle>{t('customers.archiveTitle', { name })}</DialogTitle>
          <DialogDescription>{t('customers.archiveBody')}</DialogDescription>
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
            {t('customers.archive')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
