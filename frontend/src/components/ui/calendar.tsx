import { arEG, enGB } from 'date-fns/locale'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { DayPicker, getDefaultClassNames } from 'react-day-picker'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

/**
 * A month grid (react-day-picker 9) drawn with the tokens, so it follows the theme; its words and direction follow
 * the page's language. Digits stay Latin, as everywhere in the app.
 */
export function Calendar({ className, classNames, ...props }: ComponentProps<typeof DayPicker>) {
  const { i18n } = useTranslation()
  const base = getDefaultClassNames()
  const ar = i18n.language === 'ar'

  return (
    <DayPicker
      locale={ar ? arEG : enGB}
      dir={i18n.dir()}
      numerals="latn"
      showOutsideDays
      className={cn('p-3 tabular-nums', className)}
      classNames={{
        root: cn(base.root, 'w-fit'),
        months: 'relative flex flex-col gap-4',
        month: 'flex flex-col gap-3',
        nav: 'absolute inset-x-0 top-0 flex h-8 items-center justify-between',
        button_previous: navButton,
        button_next: navButton,
        month_caption: 'flex h-8 items-center justify-center',
        caption_label: 'text-sm font-bold',
        month_grid: 'border-collapse',
        weekdays: 'flex',
        weekday: 'w-9 pb-1 text-[0.6875rem] font-semibold text-muted-foreground',
        week: 'mt-1 flex',
        day: 'relative size-9 p-0 text-center text-sm',
        day_button: cn(
          'grid size-9 place-items-center rounded-lg font-medium outline-none transition-colors',
          'hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring',
        ),
        // The band of a range: filled between the ends, the ends solid teal and rounded on their own side.
        range_middle: 'bg-primary/12 [&>button]:rounded-none [&>button]:hover:bg-primary/15',
        range_start: 'rounded-s-lg bg-primary/12 [&>button]:bg-primary [&>button]:text-primary-foreground',
        range_end: 'rounded-e-lg bg-primary/12 [&>button]:bg-primary [&>button]:text-primary-foreground',
        selected: 'font-bold',
        today: '[&>button]:ring-1 [&>button]:ring-primary/60 [&>button]:ring-inset',
        outside: 'text-muted-foreground/50',
        disabled: 'pointer-events-none text-muted-foreground/35',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) => {
          const Icon = orientation === 'left' ? ChevronLeftIcon : ChevronRightIcon
          return <Icon aria-hidden className="size-4 rtl:rotate-180" />
        },
      }}
      {...props}
    />
  )
}

const navButton = cn(
  'z-10 grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors outline-none',
  'hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring',
  'aria-disabled:pointer-events-none aria-disabled:opacity-40',
)
