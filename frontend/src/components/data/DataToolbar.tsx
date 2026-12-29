import { FilterXIcon } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useElementWidth } from '@/lib/useElementWidth'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { cn } from '@/lib/utils'

import { FiltersButton, MoreFilters } from './MoreFilters'

type Props = {
  /** Names the filter group for screen readers. */
  label: string
  /** The search box: always first, and always in view. */
  search?: ReactNode
  /** The primary filters (two at most), always in view after the search. On a phone they move into a sheet. */
  filters?: ReactNode
  /** The filters used less often: behind "Filters (n)" in a popover, so the bar stays one row. */
  more?: ReactNode
  /** How many of the `more` filters are set: the count on their button. */
  moreActive?: number
  /** How many filters (not the search) are set: shown on the phone's "Filters" button. */
  activeFilters?: number
  /** Whether the search or any filter is set: what "clear filters" undoes. */
  filtered: boolean
  onClear: () => void
  /** The list's own actions at the far end (columns, export), apart from the filter group. */
  end?: ReactNode
  className?: string
}

/** Below this width (a tablet, or a desktop with the sidebar open and little room) the primary filters join the rest. */
export const ROOMY_TOOLBAR = 880

/**
 * The bar above every list, in one fixed order: search, primary filters, "Filters (n)" with the rest, then "Clear
 * filters", which is always there as the last item of the group and disabled while nothing is set (owner rule). The
 * list's actions sit at the far end. With little room (under `ROOMY_TOOLBAR`) every filter goes into the popover, and
 * on a phone into a bottom sheet, so the bar stays one row.
 */
export function DataToolbar(props: Props) {
  const { label, search, filters, more, moreActive = 0, activeFilters = 0, filtered, onClear, end, className } = props
  const { t } = useTranslation()
  const phone = useMediaQuery('(max-width: 639px)')
  const [open, setOpen] = useState(false)
  const bar = useRef<HTMLDivElement>(null)
  const group = useRef<HTMLFieldSetElement>(null)
  const width = useElementWidth(bar)
  // The width the primary filters need on one row: starts at ROOMY_TOOLBAR and grows when a row is seen to wrap.
  const [room, setRoom] = useState(ROOMY_TOOLBAR)
  const folded = Boolean(filters || more) && phone
  // Not measured yet (0): as roomy, so the first paint is the desktop one.
  const tight = Boolean(more) && width > 0 && width < room
  useLayoutEffect(() => {
    const items = group.current?.querySelectorAll<HTMLElement>(':scope > :not(legend)')
    if (folded || tight || width === 0 || !more || !items?.length) return
    if (items[items.length - 1]!.offsetTop > items[0]!.offsetTop + 4) setRoom(width + 1)
    // The filter nodes change when a value is chosen (a longer label may wrap the row): measured again then.
  }, [folded, tight, width, more, filters])

  const clear = (
    <Button variant="ghost" onClick={onClear} disabled={!filtered} className="h-9 shrink-0 px-3">
      <FilterXIcon aria-hidden />
      {t('list.clearFilters')}
    </Button>
  )

  return (
    // Top-aligned: should the filters ever wrap, the list's actions stay level with the first row.
    <div ref={bar} data-print="hide" className={cn('flex flex-wrap items-start gap-2', className)}>
      {/* Phone: the search and the Filters button share the first row; the actions sit on the next. */}
      <fieldset
        ref={group}
        className={cn(
          'flex min-w-0 flex-1 items-center gap-2',
          folded ? 'basis-full flex-nowrap *:data-[slot=search]:basis-auto' : 'flex-wrap',
        )}
      >
        <legend className="sr-only">{label}</legend>
        {search}
        {folded ? (
          <FiltersButton active={activeFilters} onClick={() => setOpen(true)} />
        ) : tight ? (
          <MoreFilters active={activeFilters} clear={clear}>
            {filters}
            {more}
          </MoreFilters>
        ) : (
          <>
            {filters}
            {more && (
              <MoreFilters active={moreActive} clear={clear}>
                {more}
              </MoreFilters>
            )}
          </>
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
            <div className="flex flex-col gap-3 overflow-y-auto px-5 py-4 [--filter-w:100%] *:w-full">
              {filters}
              {more}
            </div>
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
