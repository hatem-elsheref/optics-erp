import { MapPinIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/**
 * Where a document line's item sits in the current branch ("درج 3"), beside the line, so whoever counts or shelves it
 * walks straight there. Nothing when the branch has no shelf for it. Every form fed by `ScanLineEntry` shows it.
 */
export function ShelfTag({ location }: { location: string | null | undefined }) {
  const { t } = useTranslation()
  if (!location) return null
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <MapPinIcon aria-hidden className="size-3.5 shrink-0" />
      <span className="sr-only">{t('stock.location')}</span>
      <span dir="auto">{location}</span>
    </span>
  )
}
