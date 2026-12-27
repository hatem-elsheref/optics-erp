import { ArrowLeftIcon, HistoryIcon } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { EventTile } from '@/components/EventIcon'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { eventName, type AuditEvent } from '@/lib/audit'
import { useAuth } from '@/lib/session'
import { ago, occurredAtCairo } from '@/lib/time'
import { cn } from '@/lib/utils'

import { runsOf, type Run } from './activityRuns'

function useRunTitle() {
  const { t } = useTranslation()
  return ({ event, count }: Run) => {
    if (count === 1) return eventName(t, event.event)
    if (event.event === 'auth.login_failed') return t('home.activity.failedLogins', { count })
    return t('home.activity.times', { count, event: eventName(t, event.event) })
  }
}

// Icon, what happened (and who), where, when. The middle column keeps the time beside the row it belongs to.
function Row({ run, branches }: { run: Run; branches: Map<string, string> }) {
  const { t, i18n } = useTranslation()
  const title = useRunTitle()
  const { event } = run
  const branch = event.branch_id ? (branches.get(event.branch_id) ?? '—') : t('home.activity.shop')
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <EventTile event={event.event} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {title(run)}
          {event.subject_label && (
            <span className="font-normal text-muted-foreground">
              {' · '}
              <bdi>{event.subject_label}</bdi>
            </span>
          )}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {event.actor_name && <bdi>{event.actor_name}</bdi>}
          {/* On a phone there is no room for the middle column: the place joins this line. */}
          <span className="sm:hidden">
            {event.actor_name && ' · '}
            {branch}
          </span>
        </p>
      </div>
      <span className="hidden w-32 shrink-0 truncate text-sm text-muted-foreground sm:block">{branch}</span>
      <time
        dateTime={event.occurred_at}
        title={occurredAtCairo(event.occurred_at, i18n.language)}
        className="w-24 shrink-0 text-end text-xs text-muted-foreground tabular-nums"
      >
        {ago(event.occurred_at, i18n.language)}
      </time>
    </li>
  )
}

/** The newest events of the trail the viewer may read, and the way to the whole log. */
export function LatestActivity({ events, className }: { events: AuditEvent[]; className?: string }) {
  const { t } = useTranslation()
  const { me } = useAuth()
  const titleId = useId()
  // The person's branches are every open branch for an owner; others only see events of their own.
  const branches = new Map(me.branches.map((branch) => [branch.id, branch.name]))

  return (
    <section aria-labelledby={titleId} className={cn('flex flex-col rounded-2xl border bg-card', className)}>
      <header className="flex items-center justify-between gap-3 px-5 pt-5 pb-4">
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-bold">
            {t('home.activity.title')}
          </h2>
          <p className="text-xs text-muted-foreground">{t('home.activity.sub')}</p>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/audit">
            {t('home.activity.viewAll')}
            <ArrowLeftIcon aria-hidden className="ltr:rotate-180" />
          </Link>
        </Button>
      </header>
      {events.length === 0 ? (
        <EmptyState
          bare
          icon={HistoryIcon}
          title={t('home.activity.empty')}
          description={t('home.activity.emptyHint')}
          className="flex-1 border-t"
        />
      ) : (
        <ul aria-label={t('home.activity.title')} className="divide-y border-t">
          {runsOf(events).map((run) => (
            <Row key={run.event.id} run={run} branches={branches} />
          ))}
        </ul>
      )}
    </section>
  )
}
