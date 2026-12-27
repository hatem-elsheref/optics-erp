import { ClockIcon } from 'lucide-react'
import { useState, type Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { controlClass } from '@/components/ui/control'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { TimeColumns } from '@/components/ui/time-columns'
import { formatTime, parseTime, timeParts, type HourCycle } from '@/lib/clock'
import { cn } from '@/lib/utils'

export type TimePickerProps = {
  /** `HH:mm` on a 24-hour clock (Cairo wall time), or '' for none. */
  value: string
  onChange: (value: string) => void
  /** 12 (default: ص/م in Arabic, AM/PM in English) or 24. */
  cycle?: HourCycle
  /** The minutes the list offers (typing takes any minute). Default 5. */
  minuteStep?: number
  /** The earliest and latest time that may be picked (`HH:mm`). */
  min?: string
  max?: string
  placeholder?: string
  id?: string
  name?: string
  disabled?: boolean
  className?: string
  ref?: Ref<HTMLInputElement>
  onBlur?: () => void
  'aria-label'?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/**
 * A time of day: type it ("2:30 م", "14:30", "930") or pick it from hour, minute and period lists. The field shows the
 * time the way the person reads it and keeps `HH:mm` underneath; what it cannot read goes back to the last time.
 */
/** `HH:mm` moved by some minutes, round the clock; from nothing it starts at 09:00. */
function step(time: string, minutes: number): string {
  const parts = timeParts(time)
  if (!parts) return '09:00'
  const total = (((parts.hours * 60 + parts.minutes + minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export function TimePicker({
  value,
  onChange,
  cycle = 12,
  minuteStep = 5,
  min,
  max,
  placeholder,
  className,
  onBlur,
  ref,
  ...input
}: TimePickerProps) {
  const { t, i18n } = useTranslation()
  const shown = value ? formatTime(value, i18n.language, cycle) : ''
  const [draft, setDraft] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  const inRange = (time: string) => (!min || time >= min) && (!max || time <= max)
  const commit = () => {
    if (draft === null) return
    const time = draft.trim() === '' ? '' : parseTime(draft)
    if (time !== null && (time === '' || inRange(time)) && time !== value) onChange(time)
    setDraft(null)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div data-slot="time-field" className={cn('relative w-full', className)}>
          <ClockIcon
            aria-hidden
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            ref={ref}
            {...input}
            inputMode="text"
            autoComplete="off"
            placeholder={placeholder ?? (cycle === 12 ? t('pickers.timeExample12') : t('pickers.timeExample24'))}
            value={draft ?? shown}
            onChange={(event) => setDraft(event.target.value)}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onBlur={() => {
              commit()
              onBlur?.()
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                commit()
                setOpen(false)
              } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                // The arrows step the time by the list's minutes.
                event.preventDefault()
                const time = step(
                  draft === null ? value : (parseTime(draft) ?? value),
                  event.key === 'ArrowUp' ? minuteStep : -minuteStep,
                )
                if (inRange(time)) {
                  setDraft(null)
                  onChange(time)
                }
              }
            }}
            className={cn(controlClass, 'ps-9.5 tabular-nums')}
          />
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-auto p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => {
          // A press on the field itself keeps the lists open.
          if ((event.target as HTMLElement).closest('[data-slot="time-field"]')) event.preventDefault()
        }}
      >
        <TimeColumns
          value={value}
          cycle={cycle}
          minuteStep={minuteStep}
          allowed={inRange}
          onChange={(time) => {
            setDraft(null)
            onChange(time)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
