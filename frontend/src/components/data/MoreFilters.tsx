import { SlidersHorizontalIcon } from 'lucide-react'
import { useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ignoreDropdownPanel, keepOpenForPanel } from '@/lib/dropdown'
import { cn } from '@/lib/utils'

type Props = {
  /** The filters used less often. */
  children: ReactNode
  /** How many of them are set: shown on the button, which is tinted while any is. */
  active: number
  /** "Clear filters", last inside the panel too. */
  clear: ReactNode
}

/** The button with a count of set filters: shared by the toolbar's "more" popover and the phone's sheet. */
export function FiltersButton({ active, className, ...props }: { active: number } & ComponentProps<'button'>) {
  const { t } = useTranslation()
  return (
    <Button
      variant="outline"
      className={cn('h-9 shrink-0', active > 0 && 'border-primary/40 bg-primary/6 text-foreground', className)}
      {...props}
    >
      <SlidersHorizontalIcon aria-hidden />
      {t('list.filters')}
      {active > 0 && (
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[0.6875rem] text-primary-foreground tabular-nums">
          {active}
        </span>
      )}
    </Button>
  )
}

/**
 * The secondary filters of a list, behind "Filters (n)" so the toolbar stays on one row. A picker opened inside does
 * not count as a press outside, and Escape closes the picker before the panel.
 */
export function MoreFilters({ children, active, clear }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const panel = useRef<HTMLDivElement>(null)

  return (
    <Popover open={open} onOpenChange={keepOpenForPanel(setOpen)}>
      <PopoverTrigger asChild>
        <FiltersButton active={active} aria-label={active > 0 ? `${t('list.filters')} (${active})` : undefined} />
      </PopoverTrigger>
      <PopoverContent
        ref={panel}
        tabIndex={-1}
        align="start"
        aria-label={t('list.moreFilters')}
        onInteractOutside={ignoreDropdownPanel}
        // The panel itself takes the focus: a picker opened by focus alone would cover the others.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          panel.current?.focus()
        }}
        className="flex w-76 flex-col p-0"
      >
        <div className="flex flex-col gap-2.5 p-3 [--filter-w:100%] *:w-full">{children}</div>
        <div className="flex justify-end border-t px-2 py-2">{clear}</div>
      </PopoverContent>
    </Popover>
  )
}
