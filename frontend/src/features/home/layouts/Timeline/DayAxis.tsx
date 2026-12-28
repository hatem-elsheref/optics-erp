import { useTranslation } from 'react-i18next'

import { cairoClock, hourLabel } from '@/lib/time'
import { cn } from '@/lib/utils'

import type { Timeline } from '../../shared/lanes'
import { at, centre } from './axis'
import { DayLane } from './DayLane'
import { useNow } from '../../shared/useNow'

/**
 * The day from its first event to the next hour after now, in the reading direction: hour lines, the rest of the
 * hour hatched, the "now" line, and a lane each for sign-ins, failed attempts and admin changes.
 */
export function DayAxis({ timeline }: { timeline: Timeline }) {
  const { t, i18n } = useTranslation()
  const nowIso = new Date(useNow()).toISOString()
  return (
    <div className="relative mt-8 mb-7 ps-32">
      <div aria-hidden className="pointer-events-none absolute inset-y-0 start-32 end-0">
        {timeline.ticks.map((tick) => (
          <span
            key={tick.hour}
            className="absolute -top-1 -bottom-6 border-s border-dashed border-muted-foreground/15"
            style={at(tick.pos)}
          >
            <span className={cn('absolute -bottom-0.5 text-xs whitespace-nowrap text-muted-foreground', centre)}>
              {hourLabel(tick.hour, i18n.language)}
            </span>
          </span>
        ))}
        <span
          className="absolute -top-1.5 -bottom-1 end-0 rounded-e-lg bg-[repeating-linear-gradient(-45deg,var(--color-muted)_0_6px,transparent_6px_12px)] opacity-50"
          style={at(timeline.nowPos)}
        />
        <span className="absolute -top-3 -bottom-1 w-0.5 bg-primary" style={at(timeline.nowPos)}>
          <b
            className={cn(
              'absolute -top-4 start-0 rounded-md bg-primary px-1.5 whitespace-nowrap text-xs font-extrabold text-primary-foreground tabular-nums',
              centre,
            )}
          >
            {cairoClock(nowIso, i18n.language)}
          </b>
        </span>
      </div>
      <ul aria-label={t('home.timeline.title')}>
        {timeline.lanes.map((lane) => (
          <DayLane key={lane.id} lane={lane} />
        ))}
      </ul>
    </div>
  )
}
