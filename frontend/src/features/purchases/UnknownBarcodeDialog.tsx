import { PackagePlusIcon, SearchIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { CopyButton } from '@/components/CopyButton'
import { screens } from '@/components/layout/screens'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type Props = { barcode: string; onClose: () => void }

/**
 * A scanned code no item has, for someone who may add items (spec §15.6). The item is added in a new tab, the barcode
 * already in its first variant, so this draft stays open; scanning again then adds the line.
 */
export function UnknownBarcodeDialog({ barcode, onClose }: Props) {
  const { t } = useTranslation()
  const isolated = `\u2066${barcode}\u2069`

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('purchases.unknown.title')}</DialogTitle>
          <DialogDescription>{t('purchases.unknown.body', { barcode: isolated })}</DialogDescription>
        </DialogHeader>
        <p className="flex items-center gap-1 self-start rounded-xl border bg-muted px-3 py-2">
          <span dir="ltr" className="font-mono text-sm tabular-nums">
            {barcode}
          </span>
          <CopyButton value={barcode} label={t('purchases.unknown.copy')} />
        </p>
        <DialogFooter className="flex-wrap">
          <Button type="button" variant="ghost" className="me-auto" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button asChild variant="outline">
            <Link to={`${screens.products.path}?q=${encodeURIComponent(barcode)}`} target="_blank" onClick={onClose}>
              <SearchIcon aria-hidden />
              {t('purchases.unknown.existing')}
            </Link>
          </Button>
          <Button asChild>
            <Link
              to={`${screens.products.path}/new?barcode=${encodeURIComponent(barcode)}`}
              target="_blank"
              onClick={onClose}
            >
              <PackagePlusIcon aria-hidden />
              {t('purchases.unknown.newProduct')}
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
