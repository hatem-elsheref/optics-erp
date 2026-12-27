import { HistoryIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EventTile } from '@/components/EventIcon'
import { TableFooter } from '@/components/data/TableChrome'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { RelativeTime } from '@/components/RelativeTime'
import { EmptyState } from '@/components/ui/empty-state'
import { eventName, type AuditEvent } from '@/lib/audit'

import { useUserActivity } from './hooks'

function Row({ event }: { event: AuditEvent }) {
  const { t } = useTranslation()
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <EventTile event={event.event} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{eventName(t, event.event)}</p>
        {event.actor_name && (
          <p className="truncate text-xs text-muted-foreground">{t('users.by', { name: event.actor_name })}</p>
        )}
      </div>
      <RelativeTime at={event.occurred_at} className="shrink-0 text-xs text-muted-foreground" />
    </li>
  )
}

/** The trail filtered to this person: sign-ins, edits, password resets, newest first, ten to a page. */
export function UserActivity({ userId }: { userId: string }) {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const list = useUserActivity(userId, page, true)
  const events = list.data?.data
  const paging = { perPage: 10, setPage, setPerPage: () => {} }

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
          <TableFooter>
            <ListPager list={list} paging={paging} fixedSize />
          </TableFooter>
        </section>
      )}
      {events?.length === 0 && <EmptyState icon={HistoryIcon} title={t('users.activityEmpty')} />}
      <ListStatus list={list} paging={paging} columns={3} fixedSize pager={false} />
    </div>
  )
}
