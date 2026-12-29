import { ColumnsMenu } from '@/components/data/ColumnsMenu'
import type { ColumnsState } from '@/components/data/columns'
import { DataToolbar } from '@/components/data/DataToolbar'
import { ExportButton } from '@/components/data/ExportButton'
import { FilterSelect } from '@/components/data/FilterSelect'
import { SearchInput } from '@/components/data/SearchInput'
import { useAllBranches } from '@/lib/branches'
import { useAllRoles, roleLabel } from '@/lib/roles'
import { useAuth } from '@/lib/session'
import type { useListParams } from '@/lib/useListParams'
import { useTranslation } from 'react-i18next'

import type { User } from './api'

type Props = {
  params: ReturnType<typeof useListParams<'q' | 'role_id' | 'branch_id' | 'status' | 'sort'>>
  filtered: boolean
  onClear: () => void
  columns: ColumnsState<User>
}

/** Search by name, username or mobile; filter by role, branch and status; columns and the export at the end. */
export function UserToolbar({ params, filtered, onClear, columns }: Props) {
  const { t } = useTranslation()
  const { me, can } = useAuth()
  const roles = useAllRoles().data ?? []
  const everywhere = can('branches.all')
  // Every branch with `branches.all`, else one's own: a branch outside reach would only show an empty list.
  const all = useAllBranches(everywhere)
  const branches = (everywhere ? all.data : me.branches) ?? []
  const { values, sent, update } = params
  const active = [values.role_id, values.branch_id, values.status].filter(Boolean).length

  return (
    <DataToolbar
      label={t('list.filters')}
      filtered={filtered}
      activeFilters={active}
      onClear={onClear}
      search={<SearchInput label={t('users.search')} value={values.q} onChange={(q) => update({ q })} />}
      filters={
        <>
          <FilterSelect
            label={t('users.role')}
            value={values.role_id}
            options={roles.map((role) => ({ value: role.id, label: roleLabel(role, t) }))}
            onChange={(role_id) => update({ role_id })}
          />
          <FilterSelect
            label={t('users.status')}
            value={values.status}
            options={[
              { value: 'active', label: t('users.active') },
              { value: 'inactive', label: t('users.inactive') },
            ]}
            onChange={(status) => update({ status })}
          />
        </>
      }
      moreActive={values.branch_id ? 1 : 0}
      more={
        branches.length > 1 && (
          <FilterSelect
            label={t('users.branch')}
            value={values.branch_id}
            options={branches.map((branch) => ({ value: branch.id, label: branch.name, hint: branch.code }))}
            onChange={(branch_id) => update({ branch_id })}
          />
        )
      }
      end={
        <>
          <ColumnsMenu columns={columns} />
          <ExportButton path="/api/users/export" params={sent} fallbackName="users.csv" />
        </>
      }
    />
  )
}
