import { useQuery } from '@tanstack/react-query'
import { ArrowLeftIcon, BellIcon, ShieldAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { errorMessage } from '@/api/errors'
import { queryKeys } from '@/api/queryKeys'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { RowsSkeleton } from '@/components/ui/skeleton'
import { Hint } from '@/components/ui/tooltip'
import { eventName, listAuditEvents, type AuditEvent } from '@/lib/audit'
import { useAuth } from '@/lib/session'
import { cn } from '@/lib/utils'

import { screens } from './screens'

const SHOWN = 6

/** "5 minutes ago", in the page's language with Latin digits. */
function ago(iso: string, language: string): string {
  const seconds = Math.round((Date.parse(iso) - Date.now()) / 1000)
  const format = new Intl.RelativeTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en', { numeric: 'auto' })
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ['second', 60],
    ['minute', 60],
    ['hour', 24],
    ['day', 30],
    ['month', 12],
  ]
  let value = seconds
  for (const [unit, size] of steps) {
    if (Math.abs(value) < size) return format.format(value, unit)
    value = Math.round(value / size)
  }
  return format.format(value, 'year')
}

function EventRow({ event }: { event: AuditEvent }) {
  const { t, i18n } = useTranslation()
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
        <p className="truncate text-sm font-semibold">{eventName(t, event.event)}</p>
        <p className="truncate text-xs text-muted-foreground">
          {[event.actor_name, event.subject_label].filter(Boolean).join(' · ') || '—'}
        </p>
      </div>
      <time dateTime={event.occurred_at} className="shrink-0 text-xs text-muted-foreground">
        {ago(event.occurred_at, i18n.language)}
      </time>
    </li>
  )
}

function Latest() {
  const { t } = useTranslation()
  // Fetched when the panel opens, and fresh each time: every write anywhere adds to the trail.
  const latest = useQuery({
    queryKey: queryKeys.auditEvents.list({ latest: true }),
    queryFn: ({ signal }) => listAuditEvents({}, null, signal),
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

/**
 * The bell: the shop's latest activity for whoever may read the trail, else a calm empty panel. No counts are
 * invented; there is no "unread" state until the backend keeps one.
 */
export function AlertsBell() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const [open, setOpen] = useState(false)
  const allowed = can(screens.audit.permission)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Hint label={t('alerts.title')} side="bottom">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t('alerts.title')}>
            <BellIcon aria-hidden strokeWidth={1.9} />
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent className="w-[min(24rem,calc(100vw-1.5rem))] p-0">
        <div className="border-b px-4 py-3">
          <p className="text-sm font-bold">{t('alerts.title')}</p>
          <p className="text-xs text-muted-foreground">{t('alerts.sub')}</p>
        </div>
        <div className="max-h-[min(24rem,60dvh)] overflow-y-auto px-4 py-3">
          {allowed ? <Latest /> : <EmptyState bare icon={BellIcon} title={t('alerts.noAccess')} />}
        </div>
        {allowed && (
          <div className="border-t p-2">
            <Button asChild variant="ghost" className="w-full justify-between">
              <Link to={screens.audit.path} onClick={() => setOpen(false)}>
                {t('alerts.viewAll')}
                <ArrowLeftIcon aria-hidden className="ltr:rotate-180" />
              </Link>
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
