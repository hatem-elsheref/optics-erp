import { FilterXIcon, SlidersHorizontalIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { cn } from '@/lib/utils'

type Props = {
  /** Names the filter group for screen readers. */
  label: string
  /** The search box: always first, and always in view. */
  search?: ReactNode
  /** The filters, after the search. On a phone they move into a "Filters" sheet. */
  filters?: ReactNode
  /** How many filters (not the search) are set: shown on the phone's "Filters" button. */
  activeFilters?: number
  /** Whether the search or any filter is set: what "clear filters" undoes. */
  filtered: boolean
  onClear: () => void
  /** The list's own actions at the far end (columns, export), apart from the filter group. */
  end?: ReactNode
  className?: string
}

/**
 * The bar above every list, in one fixed order: search, filters, then "Clear filters", which is always there as the
 * last item of the group and disabled while nothing is set (owner rule). The list's actions sit at the far end.
 */
export function DataToolbar({ label, search, filters, activeFilters = 0, filtered, onClear, end, className }: Props) {
  const { t } = useTranslation()
  const phone = useMediaQuery('(max-width: 639px)')
  const [open, setOpen] = useState(false)
  const folded = Boolean(filters) && phone

  const clear = (
    <Button variant="ghost" onClick={onClear} disabled={!filtered} className="h-9 shrink-0 px-3">
      <FilterXIcon aria-hidden />
      {t('list.clearFilters')}
    </Button>
  )

  return (
    // Top-aligned: when the filters wrap onto a second row, the list's actions stay level with the first one.
    <div data-print="hide" className={cn('flex flex-wrap items-start gap-2', className)}>
      {/* Phone: the search and the Filters button share the first row; the actions sit on the next. */}
      <fieldset
        className={cn(
          'flex min-w-0 flex-1 items-center gap-2',
          folded ? 'basis-full flex-nowrap *:data-[slot=search]:basis-auto' : 'flex-wrap',
        )}
      >
        <legend className="sr-only">{label}</legend>
        {search}
        {folded ? (
          <Button
            variant="outline"
            onClick={() => setOpen(true)}
            className={cn('h-9 shrink-0', activeFilters > 0 && 'border-primary/40 bg-primary/6')}
          >
            <SlidersHorizontalIcon aria-hidden />
            {t('list.filters')}
            {activeFilters > 0 && (
              <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[0.6875rem] text-primary-foreground tabular-nums">
                {activeFilters}
              </span>
            )}
          </Button>
        ) : (
          filters
        )}
        {!folded && clear}
      </fieldset>
      {end && <div className="flex shrink-0 items-center gap-2 max-sm:ms-auto">{end}</div>}

      {folded && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" showClose className="gap-0">
            <div className="border-b px-5 pt-4 pb-3 pe-14">
              <SheetTitle>{t('list.filters')}</SheetTitle>
              <SheetDescription className="sr-only">{label}</SheetDescription>
            </div>
            <div className="flex flex-col gap-3 overflow-y-auto px-5 py-4 *:w-full">{filters}</div>
            <div className="flex items-center justify-between gap-2 border-t px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {clear}
              <Button onClick={() => setOpen(false)}>{t('list.showResults')}</Button>
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  )
}
