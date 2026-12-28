import { useTranslation } from 'react-i18next'

import { cairoClock, hourLabel } from '@/lib/time'

import type { DayEvent } from '../../api'
import { byHour } from '../../shared/lanes'
import { EventDot, EventText } from '../../shared/EventLine'
import { whoOf } from '../../shared/facts'

/** Rows shown per hour before "and n more"; the rest are one tap away in the log. */
const PER_HOUR = 5

type Run = { event: DayEvent; count: number }

/** Back-to-back events that say the same thing (what, and who) told once, with how many. */
function runsOf(events: DayEvent[]): Run[] {
  const runs: Run[] = []
  for (const event of events) {
    const last = runs.at(-1)
    if (last && last.event.event === event.event && whoOf(last.event) === whoOf(event)) last.count += 1
    else runs.push({ event, count: 1 })
  }
  return runs
}

/** On a phone the axis stands up: the day by hour, the latest first, repeats folded, a few lines per hour. */
export function HourList({ events }: { events: DayEvent[] }) {
  const { t, i18n } = useTranslation()
  return (
    <ol className="mt-4 flex flex-col gap-4">
      {byHour(events).map(({ hour, events: list }) => {
        const runs = runsOf(list)
        const hidden = runs.slice(PER_HOUR).reduce((sum, run) => sum + run.count, 0)
        return (
          <li key={hour} className="relative border-s ps-4">
            <h3 className="mb-1 flex items-baseline justify-between text-xs font-bold text-muted-foreground tabular-nums">
              {hourLabel(hour, i18n.language)}
              <span className="font-medium">{t('home.branches.events', { count: list.length })}</span>
            </h3>
            <ul className="flex flex-col">
              {runs.slice(0, PER_HOUR).map(({ event, count }) => (
                <li key={event.id} className="flex h-9 items-center gap-2.5 text-sm text-muted-foreground">
                  <EventDot event={event.event} />
                  <time dateTime={event.occurred_at} className="w-14 shrink-0 text-xs tabular-nums">
                    {cairoClock(event.occurred_at, i18n.language)}
                  </time>
                  <EventText event={event} />
                  {count > 1 && <span className="ms-auto shrink-0 text-xs font-bold tabular-nums">×{count}</span>}
                </li>
              ))}
              {hidden > 0 && (
                <li className="py-1 text-xs text-muted-foreground">
                  {t('home.timeline.moreInHour', { count: hidden })}
                </li>
              )}
            </ul>
          </li>
        )
      })}
    </ol>
  )
}
