import { CalendarIcon, XIcon } from 'lucide-react'
import { useState, type Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { Calendar } from '@/components/ui/calendar'
import { controlClass } from '@/components/ui/control'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { dayLimits, fromLocalDay, toLocalDay } from '@/lib/days'
import { cairoDay, cairoToday } from '@/lib/time'
import { cn } from '@/lib/utils'

/** How far the year list reaches when no `max` is given. */
const FIRST_MONTH = new Date(2015, 0)
const LAST_MONTH = new Date(new Date().getFullYear() + 10, 11)

export type DatePickerProps = {
  /** A bare date (`2026-12-27`, a Cairo day), or '' for none. */
  value: string
  onChange: (value: string) => void
  /** The earliest and latest day that may be picked (bare dates). */
  min?: string
  max?: string
  placeholder?: string
  /** Shows × to take the date off again. */
  clearable?: boolean
  id?: string
  name?: string
  disabled?: boolean
  className?: string
  ref?: Ref<HTMLButtonElement>
  onBlur?: () => void
  'aria-label'?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/**
 * One day, picked from a month grid in the page's language and direction. The value is the bare date the API takes,
 * so it drops into a react-hook-form `Controller` (spread `field` and the `Field` control).
 */
export function DatePicker({
  value,
  onChange,
  min,
  max,
  placeholder,
  clearable,
  className,
  ref,
  ...trigger
}: DatePickerProps) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const selected = toLocalDay(value)
  const limits = dayLimits(min, max)
  const label = value ? cairoDay(i18n.language, `${value}T12:00:00Z`, true) : null

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className={cn('relative w-full', className)}>
        <PopoverTrigger asChild>
          <button
            ref={ref}
            type="button"
            {...trigger}
            className={cn(controlClass, 'flex items-center gap-2 text-start', clearable && value && 'pe-9')}
          >
            <CalendarIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className={cn('min-w-0 flex-1 truncate tabular-nums', !label && 'text-muted-foreground/70')}>
              {label ?? placeholder ?? t('pickers.pickDay')}
            </span>
          </button>
        </PopoverTrigger>
        {clearable && value && !trigger.disabled && (
          <button
            type="button"
            aria-label={t('pickers.clearDate')}
            onClick={() => onChange('')}
            className="absolute end-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <XIcon aria-hidden className="size-3.5" />
          </button>
        )}
      </div>
      <PopoverContent align="start" className="w-auto">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected ?? limits.endMonth ?? toLocalDay(cairoToday())}
          today={toLocalDay(cairoToday())}
          captionLayout="dropdown"
          startMonth={limits.startMonth ?? FIRST_MONTH}
          endMonth={limits.endMonth ?? LAST_MONTH}
          disabled={limits.disabled}
          onSelect={(day) => {
            if (!day) return
            onChange(fromLocalDay(day))
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
