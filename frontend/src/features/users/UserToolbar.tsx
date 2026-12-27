import { useTranslation } from 'react-i18next'

import { ExportButton } from '@/components/data/ExportButton'
import { FilterSelect } from '@/components/data/FilterSelect'
import { SearchInput } from '@/components/data/SearchInput'
import { Toolbar } from '@/components/data/Toolbar'
import { useAllBranches } from '@/lib/branches'
import { useAllRoles } from '@/lib/roles'
import { useAuth } from '@/lib/session'

import type { UserFilters } from './api'

type Props = {
  values: Required<UserFilters>
  sent: UserFilters
  update: (changes: UserFilters) => void
  filtered: boolean
  onClear: () => void
}

/** Search by name, username or mobile; filter by role, branch and status; export what is shown. */
export function UserToolbar({ values, sent, update, filtered, onClear }: Props) {
  const { t } = useTranslation()
  const { me, can } = useAuth()
  const roles = useAllRoles().data ?? []
  const everywhere = can('branches.all')
  // Every branch with `branches.all`, else one's own: a branch outside reach would only show an empty list.
  const all = useAllBranches(everywhere)
  const branches = (everywhere ? all.data : me.branches) ?? []

  return (
    <Toolbar
      label={t('list.filters')}
      filtered={filtered}
      onClear={onClear}
      end={<ExportButton path="/api/users/export" params={sent} fallbackName="users.csv" />}
    >
      <SearchInput label={t('users.search')} value={values.q} onChange={(q) => update({ q })} />
      <FilterSelect
        label={t('users.role')}
        value={values.role_id}
        options={roles.map((role) => ({ value: role.id, label: role.name }))}
        onChange={(role_id) => update({ role_id })}
      />
      {branches.length > 1 && (
        <FilterSelect
          label={t('users.branch')}
          value={values.branch_id}
          options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
          onChange={(branch_id) => update({ branch_id })}
        />
      )}
      <FilterSelect
        label={t('users.status')}
        value={values.status}
        options={[
          { value: 'active', label: t('users.active') },
          { value: 'inactive', label: t('users.inactive') },
        ]}
        onChange={(status) => update({ status })}
      />
    </Toolbar>
  )
}
