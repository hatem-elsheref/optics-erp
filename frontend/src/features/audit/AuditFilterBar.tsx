import { useTranslation } from 'react-i18next'

import { DateRangeFilter } from '@/components/data/DateRangeFilter'
import { ExportButton } from '@/components/data/ExportButton'
import { FilterSelect } from '@/components/data/FilterSelect'
import { Toolbar } from '@/components/data/Toolbar'
import type { Branch } from '@/lib/branches'
import { useAuth } from '@/lib/session'
import { useAllUsers } from '@/lib/users'

import type { AuditFilters } from './api'
import { EVENTS } from './events'
import { eventName } from './format'
import { EARLIEST_DATE, sent } from './hooks'

type Props = {
  filters: AuditFilters
  /** Those the person may ask about. */
  branches: Branch[]
  onChange: (changes: Partial<AuditFilters>) => void
  filtered: boolean
  onClear: () => void
}

/** Branch, person, action and dates in one compact bar, and the export of what they select. */
export function AuditFilterBar({ filters, branches, onChange, filtered, onClear }: Props) {
  const { t } = useTranslation()
  const { can } = useAuth()
  // The server takes a person's id only, and the staff list needs `users.manage`.
  const pickActor = can('users.manage')
  const users = useAllUsers(pickActor)

  return (
    <Toolbar
      label={t('audit.filters')}
      filtered={filtered}
      onClear={onClear}
      end={<ExportButton path="/api/audit/export" params={sent(filters)} fallbackName="audit.csv" />}
    >
      <FilterSelect
        label={t('audit.branch')}
        value={filters.branch_id}
        options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
        onChange={(branch_id) => onChange({ branch_id })}
      />
      {pickActor && (
        <FilterSelect
          label={t('audit.actor')}
          value={filters.actor_id}
          options={(users.data ?? []).map((user) => ({ value: user.id, label: user.name }))}
          onChange={(actor_id) => onChange({ actor_id })}
        />
      )}
      <FilterSelect
        label={t('audit.event')}
        value={filters.event}
        options={EVENTS.map((event) => ({ value: event, label: eventName(t, event) }))}
        onChange={(event) => onChange({ event })}
      />
      <DateRangeFilter
        value={{ from: filters.from, to: filters.to }}
        onChange={({ from, to }) => onChange({ from, to })}
        earliest={EARLIEST_DATE}
      />
    </Toolbar>
  )
}
