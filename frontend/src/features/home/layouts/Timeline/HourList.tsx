import { useTranslation } from 'react-i18next'

import { cairoClock, hourLabel } from '@/lib/time'

import type { DayEvent } from '../../api'
import { byHour } from '../../shared/lanes'
import { EventDot, EventText } from '../../shared/EventLine'

/** On a phone the axis stands up: the day by hour, the latest first, each event on its own line. */
export function HourList({ events }: { events: DayEvent[] }) {
  const { i18n } = useTranslation()
  return (
    <ol className="mt-4 flex flex-col gap-4">
      {byHour(events).map(({ hour, events: list }) => (
        <li key={hour} className="relative border-s ps-4">
          <h3 className="mb-1 text-xs font-bold text-muted-foreground tabular-nums">
            {hourLabel(hour, i18n.language)}
          </h3>
          <ul className="flex flex-col">
            {list.map((event) => (
              <li key={event.id} className="flex h-9 items-center gap-2.5 text-sm text-muted-foreground">
                <EventDot event={event.event} />
                <time dateTime={event.occurred_at} className="w-14 shrink-0 text-xs tabular-nums">
                  {cairoClock(event.occurred_at, i18n.language)}
                </time>
                <EventText event={event} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}
