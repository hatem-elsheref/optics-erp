import { useTranslation } from 'react-i18next'

import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { Branch } from '@/lib/branches'
import { useAuth } from '@/lib/session'
import { useAllUsers } from '@/lib/users'

import type { AuditFilters } from './api'
import { EVENTS } from './events'
import { FilterSelect } from './FilterSelect'
import { eventName } from './format'
import { EARLIEST_DATE } from './hooks'

type Props = {
  filters: AuditFilters
  /** Those the person may ask about. */
  branches: Branch[]
  onChange: (filters: AuditFilters) => void
}

export function AuditFilterBar({ filters, branches, onChange }: Props) {
  const { t } = useTranslation()
  const { can } = useAuth()
  // The server takes a person's id only, and the staff list needs `users.manage`.
  const pickActor = can('users.manage')
  const users = useAllUsers(pickActor)
  const set = (name: keyof AuditFilters) => (value: string) => onChange({ ...filters, [name]: value })

  return (
    <fieldset className="flex flex-wrap items-end gap-3">
      <legend className="sr-only">{t('audit.filters')}</legend>
      <FilterSelect
        label={t('audit.branch')}
        value={filters.branch_id}
        options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
        onChange={set('branch_id')}
      />
      {pickActor && (
        <FilterSelect
          label={t('audit.actor')}
          value={filters.actor_id}
          options={(users.data ?? []).map((user) => ({ value: user.id, label: user.name }))}
          onChange={set('actor_id')}
        />
      )}
      <FilterSelect
        label={t('audit.event')}
        value={filters.event}
        options={EVENTS.map((event) => ({ value: event, label: eventName(t, event) }))}
        onChange={set('event')}
      />
      {(['from', 'to'] as const).map((name) => (
        <Field key={name} label={t(name === 'from' ? 'audit.from' : 'audit.to')}>
          {(control) => (
            <Input
              {...control}
              type="date"
              min={EARLIEST_DATE}
              value={filters[name]}
              onChange={(event) => set(name)(event.target.value)}
            />
          )}
        </Field>
      ))}
    </fieldset>
  )
}
