import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { EventTile } from '@/components/EventIcon'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { CopyButton } from '@/components/CopyButton'

import type { AuditEvent } from './api'
import { AuditDetails } from './AuditDetails'
import { eventName, occurredAt } from './format'
import { SubjectName } from './SubjectName'

type Props = {
  event: AuditEvent
  branches: Map<string, string>
  onClose: () => void
  /** Where the focus goes back to. */
  returnFocus: HTMLElement
}

function Meta({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className="truncate text-sm font-medium">{children}</dd>
    </div>
  )
}

/** One event in full: who, when, where, from which device, and what changed. Read only, like the whole trail. */
export function AuditDetailSheet({ event, branches, onClose, returnFocus }: Props) {
  const { t, i18n } = useTranslation()
  const branch = event.branch_id ? (branches.get(event.branch_id) ?? '—') : t('audit.shop')

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="end"
        showClose
        className="w-[min(34rem,calc(100vw-1rem))]"
        onCloseAutoFocus={(focus) => {
          focus.preventDefault()
          returnFocus.focus()
        }}
      >
        <header className="flex items-start gap-3 border-b px-6 pt-5 pb-4 pe-14">
          <EventTile event={event.event} />
          <div className="min-w-0">
            <SheetTitle className="text-lg">{eventName(t, event.event)}</SheetTitle>
            <SheetDescription>
              <SubjectName event={event} />
            </SheetDescription>
          </div>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-5">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl border bg-card/50 p-4">
            <Meta term={t('audit.when')}>
              <span className="tabular-nums">{occurredAt(event.occurred_at, i18n.language)}</span>
            </Meta>
            <Meta term={t('audit.actor')}>
              <bdi>{event.actor_name ?? '—'}</bdi>
            </Meta>
            <Meta term={t('audit.branch')}>{branch}</Meta>
            {event.ip && (
              <Meta term={t('audit.ip')}>
                <span className="inline-flex items-center gap-1">
                  <span dir="ltr">{event.ip}</span>
                  <CopyButton value={event.ip} label={t('audit.ip')} className="-my-1" />
                </span>
              </Meta>
            )}
            <Meta term={t('audit.reference')}>
              <span className="inline-flex items-center gap-1">
                <span dir="ltr" className="truncate font-mono text-xs">
                  {event.id}
                </span>
                <CopyButton value={event.id} label={t('audit.reference')} className="-my-1" />
              </span>
            </Meta>
            {event.device && (
              <div className="col-span-2">
                <Meta term={t('audit.device')}>
                  <span dir="ltr" className="font-normal text-muted-foreground" title={event.device}>
                    {event.device}
                  </span>
                </Meta>
              </div>
            )}
          </dl>
          <AuditDetails event={event} branches={branches} />
        </div>
      </SheetContent>
    </Sheet>
  )
}
