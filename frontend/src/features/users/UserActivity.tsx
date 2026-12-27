import { HistoryIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EventTile } from '@/components/EventIcon'
import { ListStatus } from '@/components/ListStatus'
import { EmptyState } from '@/components/ui/empty-state'
import { eventName, type AuditEvent } from '@/lib/audit'
import { ago, occurredAtCairo } from '@/lib/time'

import { useUserActivity } from './hooks'

function Row({ event }: { event: AuditEvent }) {
  const { t, i18n } = useTranslation()
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <EventTile event={event.event} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{eventName(t, event.event)}</p>
        {event.actor_name && (
          <p className="truncate text-xs text-muted-foreground">{t('users.by', { name: event.actor_name })}</p>
        )}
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

/** The trail filtered to this person: sign-ins, edits, password resets, newest first. */
export function UserActivity({ userId }: { userId: string }) {
  const { t } = useTranslation()
  const list = useUserActivity(userId, true)
  const events = list.data?.pages.flatMap((page) => page.data)

  return (
    <div className="flex flex-col gap-4">
      {events && events.length > 0 && (
        <section className="rounded-2xl border bg-card" aria-label={t('users.activityTitle')}>
          <h2 className="border-b px-5 py-3.5 text-sm font-bold">{t('users.activityTitle')}</h2>
          <ul className="divide-y">
            {events.map((event) => (
              <Row key={event.id} event={event} />
            ))}
          </ul>
        </section>
      )}
      {events?.length === 0 && <EmptyState icon={HistoryIcon} title={t('users.activityEmpty')} />}
      <ListStatus list={list} shown={events?.length} columns={3} />
    </div>
  )
}
