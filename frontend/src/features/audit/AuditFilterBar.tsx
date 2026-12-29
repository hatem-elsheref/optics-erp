import { useTranslation } from 'react-i18next'

import { ColumnsMenu } from '@/components/data/ColumnsMenu'
import type { ColumnsState } from '@/components/data/columns'
import { DataToolbar } from '@/components/data/DataToolbar'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { ExportButton } from '@/components/data/ExportButton'
import { FilterSelect } from '@/components/data/FilterSelect'
import { Avatar } from '@/components/layout/Avatar'
import type { Branch } from '@/lib/branches'
import { useAuth } from '@/lib/session'
import { useAllUsers } from '@/lib/users'
import { roleLabel } from '@/lib/roles'

import type { AuditEvent, AuditFilters } from './api'
import { EVENTS } from './events'
import { eventName, label } from './format'
import { EARLIEST_DATE, sent } from './hooks'

type Props = {
  filters: AuditFilters
  /** Those the person may ask about. */
  branches: Branch[]
  onChange: (changes: Partial<AuditFilters>) => void
  filtered: boolean
  onClear: () => void
  columns: ColumnsState<AuditEvent>
}

/** Action and person in view, branch and dates behind "Filters"; columns and the export of the selection at the end. */
export function AuditFilterBar({ filters, branches, onChange, filtered, onClear, columns }: Props) {
  const { t } = useTranslation()
  const { can } = useAuth()
  // The server takes a person's id only, and the staff list needs `users.manage`.
  const pickActor = can('users.manage')
  const users = useAllUsers(pickActor)
  const more = [filters.branch_id, filters.from || filters.to].filter(Boolean).length
  const active = [filters.actor_id, filters.event].filter(Boolean).length + more

  return (
    <DataToolbar
      label={t('audit.filters')}
      filtered={filtered}
      activeFilters={active}
      onClear={onClear}
      filters={
        <>
          <FilterSelect
            label={t('audit.event')}
            value={filters.event}
            searchable
            options={EVENTS.map((event) => ({
              value: event,
              label: eventName(t, event),
              group: label(t, `audit.groups.${event.split('.')[0]}`, event.split('.')[0]!),
            }))}
            onChange={(event) => onChange({ event })}
          />
          {pickActor && (
            <FilterSelect
              label={t('audit.actor')}
              value={filters.actor_id}
              searchable
              options={(users.data ?? []).map((user) => ({
                value: user.id,
                label: user.name,
                hint: user.username ? `@${user.username}` : user.role && roleLabel(user.role, t),
                picture: <Avatar name={user.name} tone="neutral" className="size-6 text-[0.6875rem]" />,
              }))}
              onChange={(actor_id) => onChange({ actor_id })}
            />
          )}
        </>
      }
      moreActive={more}
      more={
        <>
          <FilterSelect
            label={t('audit.branch')}
            value={filters.branch_id}
            options={branches.map((branch) => ({ value: branch.id, label: branch.name, hint: branch.code }))}
            onChange={(branch_id) => onChange({ branch_id })}
          />
          <DateRangePicker
            value={{ from: filters.from, to: filters.to }}
            onChange={({ from, to }) => onChange({ from, to })}
            earliest={EARLIEST_DATE}
          />
        </>
      }
      end={
        <>
          <ColumnsMenu columns={columns} />
          <ExportButton path="/api/audit/export" params={sent(filters)} fallbackName="audit.csv" />
        </>
      }
    />
  )
}
