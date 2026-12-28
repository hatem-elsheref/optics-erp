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
  /** Names the item: "Remove Sara from the family?". */
  title: string
  body: string
  /** The confirm button's words. */
  action: string
  /** Coral for taking something away; the primary colour for a change that only moves things. */
  destructive?: boolean
  onConfirm: () => void
  onClose: () => void
  /** Where the focus goes back to. */
  returnFocus: HTMLElement | null
}

/** A confirmation: Cancel first (it has the focus), then the action. Closes as soon as the action is chosen. */
export function ConfirmDialog({ title, body, action, destructive = true, onConfirm, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (!returnFocus?.isConnected) return
          event.preventDefault()
          returnFocus.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            onClick={() => {
              onConfirm()
              onClose()
            }}
          >
            {action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
