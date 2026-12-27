import { arEG, enGB } from 'date-fns/locale'
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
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
        caption_label: cn(
          'text-sm font-bold',
          // In the dropdown caption the label is the face of a native select laid over it.
          '[.rdp-dropdown_root_&]:flex [.rdp-dropdown_root_&]:h-8 [.rdp-dropdown_root_&]:items-center [.rdp-dropdown_root_&]:gap-1 [.rdp-dropdown_root_&]:rounded-lg [.rdp-dropdown_root_&]:px-2 [.rdp-dropdown_root_&]:hover:bg-muted',
        ),
        dropdowns: 'flex items-center gap-1',
        dropdown_root: cn(
          base.dropdown_root,
          'relative has-focus-visible:rounded-lg has-focus-visible:ring-2 has-focus-visible:ring-ring/30',
        ),
        dropdown:
          'absolute inset-0 z-10 cursor-pointer opacity-0 [&>option]:bg-popover [&>option]:text-popover-foreground',
        month_grid: 'border-collapse',
        weekdays: 'flex',
        weekday: 'w-9 pb-1 text-[0.6875rem] font-medium text-muted-foreground',
        week: 'mt-1 flex',
        day: 'relative size-9 p-0 text-center text-sm',
        day_button: cn(
          'grid size-9 place-items-center rounded-lg font-medium outline-none transition-colors',
          'hover:bg-muted',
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
          if (orientation === 'down') return <ChevronDownIcon aria-hidden className="size-3.5 text-muted-foreground" />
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
  'hover:bg-muted hover:text-foreground',
  'aria-disabled:pointer-events-none aria-disabled:opacity-40',
)
