import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DatePicker } from '@/components/ui/date-picker'
import { TimePicker } from '@/components/ui/time-picker'
import { cairoInstant, cairoWallTime, type HourCycle } from '@/lib/clock'
import { cn } from '@/lib/utils'

type Props = {
  /** A moment (ISO 8601), or '' for none. Picked and shown as Cairo wall time. */
  value: string
  onChange: (value: string) => void
  /** The earliest and latest day (bare dates). */
  min?: string
  max?: string
  cycle?: HourCycle
  minuteStep?: number
  clearable?: boolean
  id?: string
  disabled?: boolean
  className?: string
  onBlur?: () => void
  'aria-label'?: string
  'aria-invalid'?: boolean
}

/**
 * A moment: a day and a time side by side (stacked on a phone), read as Cairo wall time whatever the computer's
 * zone, and given back as an instant with its offset. A day without a time yet keeps the time at 09:00.
 */
export function DateTimePicker({ value, onChange, min, max, cycle, minuteStep, clearable, className, ...rest }: Props) {
  const { t } = useTranslation()
  const wall = value ? cairoWallTime(value) : null
  // The day is kept while the time is still empty, so picking it in two steps works.
  const [pendingDay, setPendingDay] = useState('')
  const day = wall?.date ?? pendingDay
  const label = rest['aria-label'] ?? t('pickers.dateTime')

  return (
    <fieldset
      id={rest.id}
      aria-label={label}
      className={cn('m-0 grid min-w-0 gap-2 border-0 p-0 sm:grid-cols-[1fr_9rem]', className)}
    >
      <DatePicker
        aria-label={t('pickers.day')}
        aria-invalid={rest['aria-invalid']}
        value={day}
        min={min}
        max={max}
        clearable={clearable}
        disabled={rest.disabled}
        onBlur={rest.onBlur}
        onChange={(date) => {
          if (date === '') {
            setPendingDay('')
            onChange('')
          } else onChange(cairoInstant(date, wall?.time ?? '09:00'))
        }}
      />
      <TimePicker
        aria-label={t('pickers.time')}
        aria-invalid={rest['aria-invalid']}
        value={wall?.time ?? ''}
        cycle={cycle}
        minuteStep={minuteStep}
        disabled={rest.disabled || day === ''}
        onBlur={rest.onBlur}
        onChange={(time) => {
          if (day !== '' && time !== '') onChange(cairoInstant(day, time))
        }}
      />
    </fieldset>
  )
}
