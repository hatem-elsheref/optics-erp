import { LogInIcon } from 'lucide-react'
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

/**
 * The session ended while the screen was open (timed out, signed out elsewhere). Said calmly over the page, which
 * stays; signing in again comes back to this same address.
 */
export function SessionExpiredDialog({ onSignIn }: { onSignIn: () => void }) {
  const { t } = useTranslation()
  return (
    <Dialog open>
      <DialogContent
        role="alertdialog"
        hideClose
        className="sm:max-w-md"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{t('session.expiredTitle')}</DialogTitle>
          <DialogDescription>{t('session.expiredHint')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button onClick={onSignIn}>
            <LogInIcon aria-hidden className="rtl:rotate-180" />
            {t('session.signInAgain')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
