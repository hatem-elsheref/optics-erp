import { BuildingIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ListEmpty } from '@/components/data/ListEmpty'
import { SearchInput } from '@/components/data/SearchInput'
import { Toolbar } from '@/components/data/Toolbar'
import { ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { Segmented } from '@/components/ui/segmented'
import { useAuth } from '@/lib/session'
import { useListParams } from '@/lib/useListParams'

import { BRANCH_FILTERS, type Branch } from './api'
import { BranchForm } from './BranchForm'
import { BranchTable } from './BranchTable'
import { useBranches } from './hooks'

/** The open sheet: which branch (none for a new one) and what opened it. */
type Editing = { branch?: Branch; opener: HTMLElement }

export function BranchesPage() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const [editing, setEditing] = useState<Editing | null>(null)
  const params = useListParams(BRANCH_FILTERS)
  const list = useBranches(params.sent)
  const branches = list.data?.pages.flatMap((page) => page.data)
  // The backend asks for both to create.
  const canCreate = can('branches.manage') && can('branches.all')
  // Without `branches.all` only one's own open branches are listed: a status filter would only empty the list.
  const canFilterStatus = can('branches.all')
  const filtered = Boolean(params.values.q || params.values.status)
  const clear = () => params.clear(['sort'])

  const addButton = canCreate && (
    <Button onClick={(event) => setEditing({ opener: event.currentTarget })}>
      <PlusIcon aria-hidden />
      {t('branches.add')}
    </Button>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={t('nav.branches')} description={t('branches.description')} actions={addButton} />

      <Toolbar label={t('list.filters')} filtered={filtered} onClear={clear}>
        <SearchInput label={t('branches.search')} value={params.values.q} onChange={(q) => params.update({ q })} />
        {canFilterStatus && (
          <Segmented
            label={t('branches.status')}
            value={params.values.status || 'all'}
            onChange={(status) => params.update({ status: status === 'all' ? '' : status })}
            options={[
              { value: 'all', label: t('list.all') },
              { value: 'active', label: t('branches.active') },
              { value: 'inactive', label: t('branches.inactive') },
            ]}
          />
        )}
      </Toolbar>

      {branches && branches.length > 0 && (
        <BranchTable
          branches={branches}
          sort={params.values.sort}
          onSort={(sort) => params.update({ sort })}
          stale={list.isPlaceholderData}
          onEdit={(branch, opener) => setEditing({ branch, opener })}
        />
      )}
      {branches?.length === 0 && !list.isPlaceholderData && (
        <ListEmpty
          filtered={filtered}
          onClear={clear}
          icon={BuildingIcon}
          title={t('branches.empty')}
          description={t('branches.emptyHint')}
          action={addButton}
        />
      )}

      <ListStatus list={list} shown={branches?.length} columns={6} />

      {editing && <BranchForm branch={editing.branch} returnFocus={editing.opener} onClose={() => setEditing(null)} />}
    </div>
  )
}
