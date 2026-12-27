import { HistoryIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ListEmpty } from '@/components/data/ListEmpty'
import { ListStatus } from '@/components/ListStatus'
import { PageHeader } from '@/components/ui/page-header'
import { useAllBranches } from '@/lib/branches'
import { useListParams } from '@/lib/useListParams'

import type { AuditEvent } from './api'
import { AuditDetailSheet } from './AuditDetailSheet'
import { AuditFilterBar } from './AuditFilterBar'
import { AuditTable } from './AuditTable'
import { useAuditEvents } from './hooks'

const FILTERS = ['branch_id', 'actor_id', 'event', 'from', 'to'] as const

/** The activity log, newest first. The route asks for `audit.view`. Filters live in the URL, so links can open it filtered. */
export function AuditPage() {
  const { t } = useTranslation()
  const params = useListParams(FILTERS)
  const list = useAuditEvents(params.values)
  const events = list.data?.pages.flatMap((page) => page.data)
  // Every branch with `branches.all`, else the person's own.
  const branches = useAllBranches(true).data ?? []
  const names = new Map(branches.map((branch) => [branch.id, branch.name]))
  const [open, setOpen] = useState<{ event: AuditEvent; opener: HTMLElement } | null>(null)
  const filtered = Object.values(params.sent).length > 0

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={t('nav.audit')} description={t('audit.description')} />
      <AuditFilterBar
        filters={params.values}
        branches={branches}
        onChange={params.update}
        filtered={filtered}
        onClear={() => params.clear()}
      />
      {events && events.length > 0 && (
        <AuditTable
          events={events}
          branches={names}
          stale={list.isPlaceholderData}
          openId={open?.event.id}
          onOpen={(event, opener) => setOpen({ event, opener })}
        />
      )}
      {events?.length === 0 && !list.isPlaceholderData && (
        <ListEmpty
          filtered={filtered}
          onClear={() => params.clear()}
          icon={HistoryIcon}
          title={t('audit.empty')}
          description={t('audit.emptyHint')}
        />
      )}
      <ListStatus list={list} shown={events?.length} columns={6} />
      {open && (
        <AuditDetailSheet event={open.event} branches={names} returnFocus={open.opener} onClose={() => setOpen(null)} />
      )}
    </div>
  )
}
