import { ArrowLeftIcon } from 'lucide-react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { cairoClock, cairoToday } from '@/lib/time'

import type { Today } from '../../api'
import { EventDot, EventText } from '../../shared/EventLine'

/** The day's latest events along the foot of the launcher, with the day's count and the way to the log. */
export function EventTicker({ today }: { today: Today }) {
  const { t, i18n } = useTranslation()
  const date = cairoToday()
  return (
    <section
      aria-label={t('home.launcher.live')}
      className="flex items-center gap-5 overflow-hidden rounded-2xl border bg-card px-5 py-3 text-sm"
    >
      <span className="flex shrink-0 items-center gap-2 font-bold text-primary">
        <span aria-hidden className="size-2 rounded-full bg-primary motion-safe:animate-pulse" />
        {t('home.launcher.live')}
      </span>
      <ol className="flex min-w-0 flex-1 items-center gap-6 overflow-hidden ltr:mask-r-from-85% rtl:mask-l-from-85% text-muted-foreground">
        {today.events.length === 0 && <li>{t('home.timeline.empty')}</li>}
        {today.events.slice(0, 6).map((event) => (
          <li key={event.id} className="flex shrink-0 items-center gap-2">
            <time dateTime={event.occurred_at} className="text-xs tabular-nums">
              {cairoClock(event.occurred_at, i18n.language)}
            </time>
            <EventDot event={event.event} />
            <EventText event={event} />
          </li>
        ))}
      </ol>
      <span className="hidden shrink-0 border-s ps-5 text-muted-foreground tabular-nums sm:block">
        <Trans
          t={t}
          i18nKey="home.launcher.today"
          count={today.events.length}
          values={{ count: today.events.length }}
          components={{ b: <b className="font-bold text-foreground" /> }}
        />
      </span>
      <Link
        to={`/audit?from=${date}&to=${date}`}
        className="inline-flex shrink-0 items-center gap-1 -mx-1 rounded px-1 font-bold text-primary outline-none transition-colors hover:bg-primary/10"
      >
        {t('home.launcher.log')}
        <ArrowLeftIcon aria-hidden className="size-3.5 ltr:rotate-180" />
      </Link>
    </section>
  )
}
