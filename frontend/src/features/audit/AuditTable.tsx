import { PanelLeftOpenIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { Column } from '@/components/data/columns'
import { EventTile } from '@/components/EventIcon'
import { Avatar } from '@/components/layout/Avatar'
import { RelativeTime } from '@/components/RelativeTime'
import { Button } from '@/components/ui/button'

import type { AuditEvent } from './api'
import { eventName, occurredAt, subjectText } from './format'
import { SubjectName } from './SubjectName'

type Options = {
  branches: Map<string, string>
  openId?: string
  onOpen: (event: AuditEvent, opener: HTMLElement) => void
}

export const hasDetails = (event: AuditEvent) => Object.keys(event.data).length > 0 || event.reason !== null

/** Who did what, to what, where and when. A row with something recorded opens its details beside the list. */
export function useAuditColumns({ branches, openId, onOpen }: Options): Column<AuditEvent>[] {
  const { t, i18n } = useTranslation()

  return [
    {
      id: 'event',
      header: t('audit.event'),
      card: 'title',
      cell: (event) => (
        <span className="flex items-center gap-2.5">
          <EventTile event={event.event} className="size-7 rounded-lg [&_svg]:size-3.5" />
          <span className="min-w-0">
            <span className="block font-medium">{eventName(t, event.event)}</span>
            {event.subject_label && (
              <bdi className="block truncate text-xs text-muted-foreground md:hidden">{subjectText(event, t)}</bdi>
            )}
          </span>
        </span>
      ),
    },
    {
      id: 'when',
      header: t('audit.when'),
      className: 'whitespace-nowrap',
      cell: (event) => (
        <>
          <span className="block text-sm tabular-nums">{occurredAt(event.occurred_at, i18n.language)}</span>
          <RelativeTime at={event.occurred_at} className="block text-xs text-muted-foreground" />
        </>
      ),
    },
    {
      id: 'actor',
      header: t('audit.actor'),
      hideBelow: 'sm',
      hideable: true,
      cell: (event) =>
        event.actor_name ? (
          <span className="flex items-center gap-2.5">
            <Avatar name={event.actor_name} tone="neutral" className="size-7 text-xs" />
            <bdi className="truncate font-medium">{event.actor_name}</bdi>
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      id: 'subject',
      header: t('audit.subject'),
      hideBelow: 'md',
      hideable: true,
      card: 'none',
      className: 'max-w-56 truncate',
      cell: (event) => <SubjectName event={event} />,
    },
    {
      id: 'branch',
      header: t('audit.branch'),
      hideBelow: 'lg',
      hideable: true,
      className: 'text-muted-foreground',
      cell: (event) => (event.branch_id ? (branches.get(event.branch_id) ?? '—') : t('audit.shop')),
    },
    {
      id: 'details',
      header: t('audit.details'),
      srHeader: true,
      card: 'end',
      className: 'w-12 px-2 text-end',
      cell: (event) =>
        hasDetails(event) && (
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
        ),
    },
  ]
}
