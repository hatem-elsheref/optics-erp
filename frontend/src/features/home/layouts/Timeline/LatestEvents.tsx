import { ArrowLeftIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { cairoClock, cairoToday } from '@/lib/time'

import type { DayEvent } from '../../api'
import { EventDot, EventText } from '../../shared/EventLine'

/** The last few events in two columns, and the way to the whole day in the log. */
export function LatestEvents({ events }: { events: DayEvent[] }) {
  const { t, i18n } = useTranslation()
  const today = cairoToday()
  return (
    <section aria-labelledby="timeline-latest">
      <div className="flex items-center justify-between">
        <h2 id="timeline-latest" className="text-sm font-bold text-muted-foreground">
          {t('home.timeline.latest')}
        </h2>
        <Link
          to={`/audit?from=${today}&to=${today}`}
          className="inline-flex items-center gap-1 -mx-1 rounded px-1 text-sm font-bold text-primary outline-none transition-colors hover:bg-primary/10"
        >
          {t('home.timeline.fullLog')}
          <ArrowLeftIcon aria-hidden className="size-3.5 ltr:rotate-180" />
        </Link>
      </div>
      {events.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">{t('home.timeline.empty')}</p>
      ) : (
        <ol className="mt-2 grid gap-x-7 sm:grid-cols-2">
          {events.slice(0, 6).map((event) => (
            <li key={event.id} className="flex h-11 items-center gap-3 border-b text-sm text-muted-foreground">
              <EventDot event={event.event} />
              <time dateTime={event.occurred_at} className="w-16 shrink-0 text-xs tabular-nums">
                {cairoClock(event.occurred_at, i18n.language)}
              </time>
              <EventText event={event} />
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
