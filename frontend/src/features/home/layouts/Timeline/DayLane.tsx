import { ShieldAlertIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { eventName } from '@/lib/audit'
import { cairoClock } from '@/lib/time'
import { cn } from '@/lib/utils'

import type { Cluster, Lane } from '../../shared/lanes'
import { SayLink, SayPhrase } from '../../shared/Say'
import { clean } from '../../shared/sentences'
import { EventDot } from '../../shared/EventLine'
import { at, centre } from './axis'

/** Admin changes get a time and a name beside their mark while there are few enough to read. */
const LABELLED = 6

const HEIGHT = { auth: 'h-20', failed: 'h-32', admin: 'h-24' } as const

/** The longest run of failed attempts, told beside it: how many, on whose account, between when. */
function Callout({ cluster }: { cluster: Cluster }) {
  const { i18n } = useTranslation()
  const right = cluster.end < 0.55
  const { run } = cluster
  return (
    <div
      className="absolute top-1/2 z-10 w-64 -translate-y-1/2 rounded-xl border bg-popover p-3 shadow-[var(--shadow-pop)]"
      style={
        right
          ? { insetInlineStart: `calc(${cluster.end * 100}% + 1.25rem)` }
          : { insetInlineEnd: `calc(${(1 - cluster.start) * 100}% + 1.25rem)` }
      }
    >
      <p className="flex items-center gap-2 text-sm font-bold text-warning">
        <ShieldAlertIcon aria-hidden className="size-4" />
        <SayPhrase phrase={{ key: 'home.timeline.cluster', values: { count: run.count } }} />
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        <SayPhrase
          phrase={{
            key: 'home.timeline.clusterOn',
            values: {
              name: clean(run.subject),
              from: cairoClock(run.from, i18n.language),
              to: cairoClock(run.to, i18n.language),
            },
          }}
        />
      </p>
      <SayLink
        to="/audit?event=auth.login_failed"
        label="home.say.reviewFailed"
        className="mt-2 text-xs no-underline"
      />
    </div>
  )
}

/** One lane: its name and count at the start, its marks along the axis. */
export function DayLane({ lane }: { lane: Lane }) {
  const { t, i18n } = useTranslation()
  const labelled = lane.id === 'admin' && lane.marks.length <= LABELLED
  return (
    <li className={cn('relative flex items-center border-t first:border-t-0', HEIGHT[lane.id])}>
      <span className="absolute -start-32 flex w-28 items-baseline justify-between">
        <b className="text-sm font-bold">{t(`home.timeline.lanes.${lane.id}`)}</b>
        <span
          className={cn(
            'text-sm font-bold tabular-nums',
            lane.id === 'failed' && lane.count > 0 ? 'text-warning' : 'text-muted-foreground',
          )}
        >
          {lane.count}
        </span>
      </span>
      <div className="relative h-full flex-1">
        <div aria-hidden className="absolute inset-0">
          {lane.clusters.map((cluster) => (
            <span
              key={cluster.run.ids[0]}
              className={cn(
                'absolute top-1/2 h-6 -translate-y-1/2 rounded-full border border-warning/40 bg-warning/12',
                centre,
              )}
              style={{
                ...at((cluster.start + cluster.end) / 2),
                width: `calc(${(cluster.end - cluster.start) * 100}% + 1.5rem)`,
              }}
            />
          ))}
          {lane.marks.map((mark, index) => (
            <span
              key={mark.event.id}
              title={`${cairoClock(mark.event.occurred_at, i18n.language)} · ${eventName(t, mark.event.event)}`}
              className={cn('absolute top-1/2 -translate-y-1/2', centre)}
              style={at(mark.pos)}
            >
              <EventDot event={mark.event.event} className="size-3 ring-[3px] ring-card" />
              {labelled && (
                <span
                  className={cn(
                    'absolute max-w-44 truncate bg-card px-1 text-xs whitespace-nowrap text-muted-foreground',
                    centre,
                    'start-1/2',
                    index % 2 === 0 ? 'bottom-5' : 'top-5',
                  )}
                >
                  <b className="font-bold text-foreground tabular-nums">
                    {cairoClock(mark.event.occurred_at, i18n.language)}
                  </b>{' '}
                  {eventName(t, mark.event.event)}
                </span>
              )}
            </span>
          ))}
        </div>
        {lane.clusters[0] && <Callout cluster={lane.clusters[0]} />}
      </div>
    </li>
  )
}
