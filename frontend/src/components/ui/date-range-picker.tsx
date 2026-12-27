import { CalendarIcon } from 'lucide-react'
import { useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { fromLocalDay, monthOf, toLocalDay } from '@/lib/days'
import { cairoToday, dayLabel, shiftDay } from '@/lib/time'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { cn } from '@/lib/utils'

/** Bare dates (`2026-12-27`), read as Cairo days by the server; empty means open on that side. */
export type DayRange = { from: string; to: string }

type Props = {
  /** Names the control and leads its text ("Dates: 21 December – 27 December"). */
  label?: string
  value: DayRange
  onChange: (range: DayRange) => void
  /** The first day that may be picked. */
  earliest?: string
}

const toLocal = (date: string) => toLocalDay(date)!
const fromLocal = fromLocalDay

/** Quick ranges, all ending by today in Cairo. */
const PRESETS = [
  { key: 'today', range: (today: string) => ({ from: today, to: today }) },
  { key: 'yesterday', range: (today: string) => ({ from: shiftDay(today, -1), to: shiftDay(today, -1) }) },
  { key: 'last7', range: (today: string) => ({ from: shiftDay(today, -6), to: today }) },
  { key: 'last30', range: (today: string) => ({ from: shiftDay(today, -29), to: today }) },
  { key: 'thisMonth', range: (today: string) => ({ from: monthOf(today).from, to: today }) },
  { key: 'lastMonth', range: (today: string) => monthOf(today, -1) },
] as const

/**
 * A day range in a popover: quick ranges (today, yesterday, last 7 / 30 days, this and last month, by Cairo's
 * calendar) beside a month grid; two months side by side on a wide screen. Lit while set, like a filter.
 */
export function DateRangePicker({ label, value, onChange, earliest }: Props) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const today = cairoToday()
  const name = label ?? t('list.dates')
  const set = value.from !== '' || value.to !== ''
  const wide = useMediaQuery('(min-width: 1024px)')

  const day = (date: string) => dayLabel(i18n.language, date)
  const text =
    value.from && value.to
      ? value.from === value.to
        ? day(value.from)
        : `${day(value.from)} – ${day(value.to)}`
      : value.from
        ? t('list.fromDay', { date: day(value.from) })
        : value.to
          ? t('list.untilDay', { date: day(value.to) })
          : null

  const pick = (range: DayRange) => {
    onChange(range)
    setOpen(false)
  }
  const selected: DateRange | undefined = set
    ? { from: value.from ? toLocal(value.from) : undefined, to: value.to ? toLocal(value.to) : undefined }
    : undefined

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          aria-label={text ? `${name}: ${text}` : name}
          className={cn('h-9 max-w-full gap-1.5 px-3 font-medium', set && 'border-primary/40 bg-primary/6')}
        >
          <CalendarIcon aria-hidden className="text-muted-foreground" />
          {text ? (
            <span className="truncate tabular-nums">{text}</span>
          ) : (
            <span className="text-muted-foreground">{name}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-auto flex-col sm:flex-row">
        <ul
          aria-label={t('list.dateRanges')}
          className="grid grid-cols-3 gap-1 border-b p-2 sm:flex sm:w-36 sm:flex-col sm:border-e sm:border-b-0"
        >
          {PRESETS.map(({ key, range: of }) => {
            const range = of(today)
            const active = value.from === range.from && value.to === range.to
            return (
              <li key={key}>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-pressed={active}
                  onClick={() => pick(range)}
                  className={cn('w-full justify-start', active && 'bg-primary/10 text-primary hover:text-primary')}
                >
                  {t(`list.${key}`)}
                </Button>
              </li>
            )
          })}
          <li className="sm:mt-auto">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => set && pick({ from: '', to: '' })}
              aria-disabled={!set || undefined}
              className="w-full justify-start"
            >
              {t('list.clearDates')}
            </Button>
          </li>
        </ul>
        <Calendar
          mode="range"
          selected={selected}
          onSelect={(range) => onChange({ from: fromLocal(range?.from), to: fromLocal(range?.to) })}
          defaultMonth={toLocal(value.to || value.from || today)}
          numberOfMonths={wide ? 2 : 1}
          pagedNavigation
          classNames={{ months: 'relative flex flex-col gap-4 lg:flex-row lg:gap-6' }}
          today={toLocal(today)}
          endMonth={toLocal(today)}
          disabled={[...(earliest ? [{ before: toLocal(earliest) }] : []), { after: toLocal(today) }]}
        />
      </PopoverContent>
    </Popover>
  )
}
