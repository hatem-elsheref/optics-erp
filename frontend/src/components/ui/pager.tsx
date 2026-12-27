import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type LoadMoreProps = {
  /** Rows shown so far. */
  shown: number
  hasMore: boolean
  busy?: boolean
  onMore: () => void
  className?: string
}

/**
 * The bar under a cursor-paged list: how many rows are shown and "load more". Busy keeps the button focusable
 * (`aria-disabled` and a guard), so the keyboard keeps its place.
 */
export function LoadMore({ shown, hasMore, busy, onMore, className }: LoadMoreProps) {
  const { t } = useTranslation()
  return (
    <div className={cn('flex items-center justify-between gap-3 text-sm text-muted-foreground', className)}>
      <span aria-live="polite" className="tabular-nums">
        {t('common.shown', { count: shown })}
      </span>
      {hasMore && (
        <Button
          variant="outline"
          size="sm"
          loading={busy}
          aria-disabled={busy || undefined}
          onClick={() => busy || onMore()}
        >
          {t('common.loadMore')}
        </Button>
      )}
    </div>
  )
}
