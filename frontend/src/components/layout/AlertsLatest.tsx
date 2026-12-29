import { useQuery } from '@tanstack/react-query'
import { BellIcon, ShieldAlertIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { errorMessage } from '@/api/errors'
import { queryKeys } from '@/api/queryKeys'
import { RelativeTime } from '@/components/RelativeTime'
import { EmptyState } from '@/components/ui/empty-state'
import { RowsSkeleton } from '@/components/ui/skeleton'
import { eventName, listAuditEvents, type AuditEvent } from '@/lib/audit'
import { cn } from '@/lib/utils'

const SHOWN = 6

function EventRow({ event }: { event: AuditEvent }) {
  const { t } = useTranslation()
  const failed = event.event === 'auth.login_failed'
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <span
        className={cn(
          'mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg',
          failed ? 'bg-warning/12 text-warning' : 'bg-muted text-muted-foreground',
        )}
      >
        {failed ? (
          <ShieldAlertIcon aria-hidden className="size-4" />
        ) : (
          <span aria-hidden className="size-1.5 rounded-full bg-current" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{eventName(t, event.event)}</p>
        <p className="truncate text-xs text-muted-foreground">
          {[event.actor_name, event.subject_label].filter(Boolean).join(' · ') || '—'}
        </p>
      </div>
      <RelativeTime at={event.occurred_at} className="shrink-0 text-xs text-muted-foreground" />
    </li>
  )
}

export function Latest() {
  const { t } = useTranslation()
  // Fetched when the panel opens, and fresh each time: every write anywhere adds to the trail.
  const latest = useQuery({
    queryKey: queryKeys.auditEvents.list({ latest: true }),
    queryFn: ({ signal }) => listAuditEvents({ per_page: 10 }, signal),
    select: (page) => page.data.slice(0, SHOWN),
    refetchOnMount: 'always',
  })

  if (latest.isPending) return <RowsSkeleton rows={4} rowClass="h-10" />
  if (latest.isError) return <EmptyState bare tone="danger" title={errorMessage(latest.error)} />
  if (latest.data.length === 0)
    return <EmptyState bare icon={BellIcon} title={t('alerts.none')} description={t('alerts.noneHint')} />
  return (
    <ul className="-mx-4 -my-3 divide-y">
      {latest.data.map((event) => (
        <EventRow key={event.id} event={event} />
      ))}
    </ul>
  )
}
