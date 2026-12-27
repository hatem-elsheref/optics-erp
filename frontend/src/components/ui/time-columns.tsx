import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { fromTwelve, periodOf, timeParts, type HourCycle } from '@/lib/clock'
import { cn } from '@/lib/utils'

type Props = {
  value: string
  cycle: HourCycle
  minuteStep: number
  allowed: (time: string) => boolean
  onChange: (time: string) => void
}

const pad = (value: number) => String(value).padStart(2, '0')

/** Hour, minute and (on a 12-hour clock) period as scrolling lists; the chosen item scrolls into view on open. */
export function TimeColumns({ value, cycle, minuteStep, allowed, onChange }: Props) {
  const { t, i18n } = useTranslation()
  const parts = timeParts(value) ?? { hours: -1, minutes: -1 }
  const pm = parts.hours >= 12
  const hours = cycle === 12 ? Array.from({ length: 12 }, (_, i) => i + 1) : Array.from({ length: 24 }, (_, i) => i)
  const minutes = Array.from({ length: Math.ceil(60 / minuteStep) }, (_, i) => i * minuteStep)
  if (parts.minutes >= 0 && !minutes.includes(parts.minutes)) minutes.push(parts.minutes)
  minutes.sort((a, b) => a - b)

  const base = parts.hours >= 0 ? parts : { hours: cycle === 12 ? 9 : 9, minutes: 0 }
  const make = (hour: number, minute: number, isPm: boolean) =>
    cycle === 12 ? fromTwelve(hour, minute, isPm) : `${pad(hour)}:${pad(minute)}`
  const shownHour = cycle === 12 ? base.hours % 12 || 12 : base.hours
  const basePm = parts.hours >= 0 ? pm : false

  return (
    <div className="flex h-60 divide-x divide-border rtl:divide-x-reverse" dir="ltr">
      <Column label={t('pickers.hours')}>
        {hours.map((hour) => {
          const time = make(hour, base.minutes, basePm)
          return (
            <Item
              key={hour}
              selected={parts.hours >= 0 && hour === shownHour}
              disabled={!allowed(time)}
              onPick={() => onChange(time)}
            >
              {cycle === 12 ? hour : pad(hour)}
            </Item>
          )
        })}
      </Column>
      <Column label={t('pickers.minutes')}>
        {minutes.map((minute) => {
          const time = make(shownHour, minute, basePm)
          return (
            <Item
              key={minute}
              selected={minute === parts.minutes}
              disabled={!allowed(time)}
              onPick={() => onChange(time)}
            >
              {pad(minute)}
            </Item>
          )
        })}
      </Column>
      {cycle === 12 && (
        <Column label={t('pickers.period')}>
          {[false, true].map((isPm) => {
            const time = make(shownHour, base.minutes, isPm)
            return (
              <Item
                key={String(isPm)}
                selected={parts.hours >= 0 && isPm === pm}
                disabled={!allowed(time)}
                onPick={() => onChange(time)}
              >
                {periodOf(isPm ? 12 : 0, i18n.language)}
              </Item>
            )
          })}
        </Column>
      )}
    </div>
  )
}

function Column({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset
      aria-label={label}
      className="m-0 flex w-16 min-w-0 flex-col gap-0.5 overflow-y-auto overscroll-contain border-0 p-1.5 [scrollbar-width:thin]"
    >
      {children}
    </fieldset>
  )
}

function Item({
  selected,
  disabled,
  onPick,
  children,
}: {
  selected: boolean
  disabled: boolean
  onPick: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView?.({ block: 'center' })
  }, [selected])
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      tabIndex={-1}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPick}
      className={cn(
        'h-8 shrink-0 rounded-md text-center text-sm tabular-nums transition-colors',
        'hover:bg-muted disabled:pointer-events-none disabled:opacity-35',
        selected && 'bg-primary font-bold text-primary-foreground hover:bg-primary',
      )}
    >
      {children}
    </button>
  )
}
