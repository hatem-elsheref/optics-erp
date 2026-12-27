import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { ListStatus } from '@/components/ListStatus'
import { useAllBranches } from '@/lib/branches'

import type { AuditFilters } from './api'
import { AuditFilterBar } from './AuditFilterBar'
import { AuditTable } from './AuditTable'
import { useAuditEvents } from './hooks'

const NONE: AuditFilters = { branch_id: '', actor_id: '', event: '', from: '', to: '' }

/** The activity log, newest first. The route asks for `audit.view`. */
export function AuditPage() {
  const { t } = useTranslation()
  // A link may open the log already filtered (`/audit?event=auth.login_failed`); the URL is read once.
  const [params] = useSearchParams()
  const [filters, setFilters] = useState<AuditFilters>(() => {
    const given = Object.keys(NONE).map((name) => [name, params.get(name) ?? ''])
    return { ...NONE, ...Object.fromEntries(given) }
  })
  const list = useAuditEvents(filters)
  const events = list.data?.pages.flatMap((page) => page.data)
  // Every branch with `branches.all`, else the person's own.
  const branches = useAllBranches(true).data ?? []
  const names = new Map(branches.map((branch) => [branch.id, branch.name]))

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{t('nav.audit')}</h1>
      <AuditFilterBar filters={filters} branches={branches} onChange={setFilters} />
      {events && events.length > 0 && <AuditTable events={events} branches={names} />}
      {events?.length === 0 && <p className="text-muted-foreground">{t('audit.empty')}</p>}
      <ListStatus list={list} />
    </div>
  )
}
