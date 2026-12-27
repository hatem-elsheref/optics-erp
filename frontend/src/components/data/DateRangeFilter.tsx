import { CalendarIcon } from 'lucide-react'
import { useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cairoToday, dayLabel, shiftDay } from '@/lib/time'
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

// The grid works in the browser's local days; a bare date maps to the same calendar day there and back.
const toLocal = (date: string) => {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  return new Date(year, month - 1, day)
}
const fromLocal = (date: Date | undefined) =>
  date
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    : ''

const PRESETS = [
  { key: 'today', days: 1 },
  { key: 'last7', days: 7 },
  { key: 'last30', days: 30 },
] as const

/** A day range in a popover: quick ranges ending today (Cairo) beside a month grid. Lit while set. */
export function DateRangeFilter({ label, value, onChange, earliest }: Props) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const today = cairoToday()
  const name = label ?? t('list.dates')
  const set = value.from !== '' || value.to !== ''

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
          className="flex gap-1 border-b p-2 sm:w-36 sm:flex-col sm:border-e sm:border-b-0"
        >
          {PRESETS.map(({ key, days }) => {
            const range = { from: shiftDay(today, 1 - days), to: today }
            const active = value.from === range.from && value.to === range.to
            return (
              <li key={key} className="flex-1 sm:flex-none">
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
          <li className="flex-1 sm:mt-auto sm:flex-none">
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
          today={toLocal(today)}
          endMonth={toLocal(today)}
          disabled={[...(earliest ? [{ before: toLocal(earliest) }] : []), { after: toLocal(today) }]}
        />
      </PopoverContent>
    </Popover>
  )
}
