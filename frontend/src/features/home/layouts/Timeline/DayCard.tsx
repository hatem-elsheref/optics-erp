import { HistoryIcon } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/ui/empty-state'
import { cairoClock } from '@/lib/time'
import { useMediaQuery } from '@/lib/useMediaQuery'

import type { Today } from '../../api'
import { buildTimeline, LANES } from '../../shared/lanes'
import { EventDot } from '../../shared/EventLine'
import { useNow } from '../../shared/useNow'
import { DayAxis } from './DayAxis'
import { HourList } from './HourList'

const LEGEND = { auth: 'auth.login', failed: 'auth.login_failed', admin: 'user.updated' } as const

/** The day card: title, since when, a legend, then the axis (a list by hour on a phone). */
export function DayCard({ today }: { today: Today }) {
  const { t, i18n } = useTranslation()
  const wide = useMediaQuery('(min-width: 768px)')
  const now = useNow()
  const timeline = useMemo(
    () => buildTimeline(today.events, now, today.truncated ? null : today.first_event_at),
    [today, now],
  )
  const empty = today.events.length === 0

  return (
    <section aria-labelledby="timeline-day" className="rounded-2xl border bg-card px-5 pt-5 pb-6 sm:px-6">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
        <h2 id="timeline-day" className="text-lg font-extrabold">
          {t('home.timeline.title')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {today.first_event_at && !empty
            ? t('home.timeline.sub', { time: cairoClock(today.first_event_at, i18n.language) })
            : t('home.timeline.subEmpty')}
        </p>
        {!empty && (
          <ul className="ms-auto flex gap-4 text-xs text-muted-foreground">
            {LANES.map((lane) => (
              <li key={lane} className="flex items-center gap-1.5">
                <EventDot event={LEGEND[lane]} />
                {t(`home.timeline.lanes.${lane}`)}
              </li>
            ))}
          </ul>
        )}
      </header>
      {empty ? (
        <EmptyState
          bare
          icon={HistoryIcon}
          title={t('home.timeline.empty')}
          description={t('home.timeline.emptyHint')}
        />
      ) : wide ? (
        <DayAxis timeline={timeline} />
      ) : (
        <HourList events={today.events} />
      )}
      {today.truncated && (
        <p className="mt-4 text-xs text-muted-foreground">
          {t('home.timeline.truncated', { count: today.events.length })}
        </p>
      )}
    </section>
  )
}
