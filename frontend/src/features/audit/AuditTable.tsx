import { ChevronDownIcon } from 'lucide-react'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'

import type { AuditEvent } from './api'
import { AuditDetails } from './AuditDetails'
import { eventName, occurredAt } from './format'

type Props = { events: AuditEvent[]; branches: Map<string, string> }

/** A row with something recorded opens to show it. */
export function AuditTable({ events, branches }: Props) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const toggle = (id: string) =>
    setOpen((held) => {
      const next = new Set(held)
      if (!next.delete(id)) next.add(id)
      return next
    })

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t('audit.when')}</TableHead>
          <TableHead>{t('audit.actor')}</TableHead>
          <TableHead>{t('audit.event')}</TableHead>
          <TableHead>{t('audit.subject')}</TableHead>
          <TableHead>{t('audit.branch')}</TableHead>
          <TableHead>{t('audit.details')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {events.map((event) => {
          const expanded = open.has(event.id)
          const details = Object.keys(event.data).length > 0 || event.reason !== null
          return (
            <Fragment key={event.id}>
              <TableRow>
                <TableCell className="whitespace-nowrap">{occurredAt(event.occurred_at, i18n.language)}</TableCell>
                <TableCell>{event.actor_name ?? '—'}</TableCell>
                <TableCell>{eventName(t, event.event)}</TableCell>
                <TableCell>
                  <bdi>{event.subject_label ?? '—'}</bdi>
                </TableCell>
                <TableCell>{branches.get(event.branch_id ?? '') ?? '—'}</TableCell>
                <TableCell>
                  {details && (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t('audit.details')}
                      aria-expanded={expanded}
                      onClick={() => toggle(event.id)}
                    >
                      <ChevronDownIcon aria-hidden className={cn(expanded && 'rotate-180')} />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
              {expanded && (
                <TableRow className="bg-muted/30">
                  <TableCell colSpan={6}>
                    <AuditDetails event={event} branches={branches} />
                  </TableCell>
                </TableRow>
              )}
            </Fragment>
          )
        })}
      </TableBody>
    </Table>
  )
}
