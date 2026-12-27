import { PanelLeftOpenIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EventTile } from '@/components/EventIcon'
import { Avatar } from '@/components/layout/Avatar'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ago } from '@/lib/time'
import { cn } from '@/lib/utils'

import type { AuditEvent } from './api'
import { eventName, occurredAt } from './format'

type Props = {
  events: AuditEvent[]
  branches: Map<string, string>
  stale?: boolean
  /** The event whose details are open. */
  openId?: string
  onOpen: (event: AuditEvent, opener: HTMLElement) => void
}

/** Who did what, to what, where and when. A row with something recorded opens its details beside the list. */
export function AuditTable({ events, branches, stale, openId, onOpen }: Props) {
  const { t, i18n } = useTranslation()

  return (
    <Table className={cn('transition-opacity', stale && 'opacity-60')}>
      <TableHeader>
        <TableRow>
          <TableHead>{t('audit.when')}</TableHead>
          <TableHead className="max-sm:hidden">{t('audit.actor')}</TableHead>
          <TableHead>{t('audit.event')}</TableHead>
          <TableHead className="max-md:hidden">{t('audit.subject')}</TableHead>
          <TableHead className="max-lg:hidden">{t('audit.branch')}</TableHead>
          <TableHead className="w-12">
            <span className="sr-only">{t('audit.details')}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {events.map((event) => {
          const details = Object.keys(event.data).length > 0 || event.reason !== null
          return (
            <TableRow key={event.id} data-state={openId === event.id ? 'selected' : undefined}>
              <TableCell className="whitespace-nowrap">
                <span className="block text-sm tabular-nums">{occurredAt(event.occurred_at, i18n.language)}</span>
                <span aria-hidden className="block text-xs text-muted-foreground">
                  {ago(event.occurred_at, i18n.language)}
                </span>
              </TableCell>
              <TableCell className="max-sm:hidden">
                {event.actor_name ? (
                  <span className="flex items-center gap-2.5">
                    <Avatar name={event.actor_name} tone="neutral" className="size-7 text-xs" />
                    <bdi className="truncate font-semibold">{event.actor_name}</bdi>
                  </span>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell>
                <span className="flex items-center gap-2.5">
                  <EventTile event={event.event} className="size-7 rounded-lg [&_svg]:size-3.5" />
                  <span className="min-w-0">
                    <span className="block">{eventName(t, event.event)}</span>
                    {event.actor_name && (
                      <bdi aria-hidden className="block truncate text-xs text-muted-foreground sm:hidden">
                        {event.actor_name}
                      </bdi>
                    )}
                  </span>
                </span>
              </TableCell>
              <TableCell className="max-w-56 truncate max-md:hidden">
                <bdi>{event.subject_label ?? '—'}</bdi>
              </TableCell>
              <TableCell className="text-muted-foreground max-lg:hidden">
                {event.branch_id ? (branches.get(event.branch_id) ?? '—') : t('audit.shop')}
              </TableCell>
              <TableCell className="px-2 text-end">
                {details && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('audit.details')}
                    aria-expanded={openId === event.id}
                    aria-haspopup="dialog"
                    onClick={(click) => onOpen(event, click.currentTarget)}
                  >
                    <PanelLeftOpenIcon aria-hidden className="ltr:rotate-180" />
                  </Button>
                )}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
