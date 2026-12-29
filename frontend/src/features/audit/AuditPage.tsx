import { HistoryIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { ListEmpty } from '@/components/data/ListEmpty'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { PageHeader } from '@/components/ui/page-header'
import { useAllBranches } from '@/lib/branches'
import { useAuth } from '@/lib/session'
import { useListParams } from '@/lib/useListParams'

import type { AuditEvent } from './api'
import { AuditDetailSheet } from './AuditDetailSheet'
import { AuditFilterBar } from './AuditFilterBar'
import { hasDetails, useAuditColumns } from './AuditTable'
import { useAuditEvents } from './hooks'

const FILTERS = ['branch_id', 'actor_id', 'event', 'from', 'to'] as const
const rowId = (event: AuditEvent) => event.id

/** The activity log, newest first. The route asks for `audit.view`. Filters live in the URL, so links can open it filtered. */
export function AuditPage() {
  const { t } = useTranslation()
  const { me } = useAuth()
  const params = useListParams(FILTERS)
  const list = useAuditEvents(params.values, { page: params.request.page, per_page: params.request.per_page })
  const events = list.data?.data
  // Every branch with `branches.all`, else the person's own.
  const branches = useAllBranches(true).data ?? []
  // A transfer names the other branch too: the person's own (`me`) as well, else its id.
  const names = new Map([...me.branches, ...branches].map((branch) => [branch.id, branch.name]))
  const [open, setOpen] = useState<{ event: AuditEvent; opener: HTMLElement } | null>(null)
  const filtered = params.isFiltered([])
  const columns = useColumns(
    'audit',
    useAuditColumns({ branches: names, openId: open?.event.id, onOpen: (event, opener) => setOpen({ event, opener }) }),
    events ?? [],
    rowId,
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={t('nav.audit')} description={t('audit.description')} />
      <AuditFilterBar
        filters={params.values}
        branches={branches}
        onChange={params.update}
        filtered={filtered}
        onClear={() => params.clear()}
        columns={columns}
      />
      {events && events.length > 0 && (
        <DataTable
          columns={columns}
          label={t('nav.audit')}
          stale={list.isPlaceholderData}
          activeId={open?.event.id}
          onRowEnter={(event, opener) => hasDetails(event) && setOpen({ event, opener })}
          cards
          footer={<ListPager list={list} paging={params} />}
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
      <ListStatus list={list} paging={params} columns={6} pager={false} />
      {open && (
        <AuditDetailSheet event={open.event} branches={names} returnFocus={open.opener} onClose={() => setOpen(null)} />
      )}
    </div>
  )
}
