import {
  ActivityIcon,
  ArrowLeftIcon,
  BuildingIcon,
  HistoryIcon,
  KeyRoundIcon,
  LogInIcon,
  ShieldAlertIcon,
  ShieldIcon,
  StoreIcon,
  UserPlusIcon,
  UserRoundIcon,
  UserXIcon,
  type LucideIcon,
} from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { eventName, type AuditEvent } from '@/lib/audit'
import { useAuth } from '@/lib/session'
import { ago, occurredAtCairo } from '@/lib/time'
import { cn } from '@/lib/utils'

const EXACT: Record<string, LucideIcon> = {
  'auth.login': LogInIcon,
  'auth.login_failed': ShieldAlertIcon,
  'auth.password_changed': KeyRoundIcon,
  'user.created': UserPlusIcon,
  'user.deactivated': UserXIcon,
}
const BY_KIND: Record<string, LucideIcon> = {
  user: UserRoundIcon,
  role: ShieldIcon,
  branch: BuildingIcon,
  tenant: StoreIcon,
}

function EventIcon({ event }: { event: string }) {
  const Icon = EXACT[event] ?? BY_KIND[event.split('.')[0] ?? ''] ?? ActivityIcon
  return <Icon aria-hidden className="size-4" strokeWidth={1.9} />
}

function Row({ event, branches }: { event: AuditEvent; branches: Map<string, string> }) {
  const { t, i18n } = useTranslation()
  const failed = event.event === 'auth.login_failed'
  const branch = event.branch_id ? (branches.get(event.branch_id) ?? '—') : t('home.activity.shop')
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-xl',
          failed ? 'bg-warning/12 text-warning' : 'bg-muted text-muted-foreground',
        )}
      >
        <EventIcon event={event.event} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {eventName(t, event.event)}
          {event.subject_label && (
            <span className="font-normal text-muted-foreground">
              {' · '}
              <bdi>{event.subject_label}</bdi>
            </span>
          )}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {event.actor_name && (
            <>
              <bdi>{event.actor_name}</bdi>
              {' · '}
            </>
          )}
          {branch}
        </p>
      </div>
      <time
        dateTime={event.occurred_at}
        title={occurredAtCairo(event.occurred_at, i18n.language)}
        className="shrink-0 text-xs text-muted-foreground tabular-nums"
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
          {events.map((event) => (
            <Row key={event.id} event={event} branches={branches} />
          ))}
        </ul>
      )}
    </section>
  )
}
