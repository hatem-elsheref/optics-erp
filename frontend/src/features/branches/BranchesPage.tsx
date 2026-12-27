import { BuildingIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ColumnsMenu } from '@/components/data/ColumnsMenu'
import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { DataToolbar } from '@/components/data/DataToolbar'
import { ListEmpty } from '@/components/data/ListEmpty'
import { SearchInput } from '@/components/data/SearchInput'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { Segmented } from '@/components/ui/segmented'
import { useAuth } from '@/lib/session'
import { useListParams } from '@/lib/useListParams'

import { BRANCH_FILTERS, BRANCH_SORT, type Branch } from './api'
import { BranchForm } from './BranchForm'
import { useBranchColumns } from './BranchTable'
import { DeactivateDialog } from './DeactivateDialog'
import { useBranches, useSetBranchActive } from './hooks'

/** The open sheet or confirmation: which branch (none for a new one) and what opened it. */
type Open = { kind: 'edit' | 'close'; branch?: Branch; opener: HTMLElement }

const rowId = (branch: Branch) => branch.id

export function BranchesPage() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const [open, setOpen] = useState<Open | null>(null)
  const params = useListParams(BRANCH_FILTERS)
  const list = useBranches(params.request)
  const branches = list.data?.data
  const toggle = useSetBranchActive()
  // The backend asks for both to create.
  const canCreate = can('branches.manage') && can('branches.all')
  const canManage = can('branches.manage')
  // Without `branches.all` only one's own open branches are listed: a status filter would only empty the list.
  const canFilterStatus = can('branches.all')
  const filtered = params.isFiltered()
  const clear = () => params.clear(['sort'])

  const columns = useColumns(
    'branches',
    useBranchColumns({
      onEdit: (branch, opener) => setOpen({ kind: 'edit', branch, opener }),
      // Closing is confirmed first; reopening is one step.
      onToggle: (branch, opener) => {
        if (toggle.isPending) return
        if (branch.is_active) setOpen({ kind: 'close', branch, opener })
        else toggle.mutate({ id: branch.id, active: true, name: branch.name })
      },
      busy: toggle.isPending,
    }),
    branches ?? [],
    rowId,
  )

  const addButton = canCreate && (
    <Button
      data-new-item
      aria-keyshortcuts="n"
      onClick={(event) => setOpen({ kind: 'edit', opener: event.currentTarget })}
    >
      <PlusIcon aria-hidden />
      {t('branches.add')}
    </Button>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={t('nav.branches')} description={t('branches.description')} actions={addButton} />

      <DataToolbar
        label={t('list.filters')}
        filtered={filtered}
        activeFilters={params.values.status ? 1 : 0}
        onClear={clear}
        search={
          <SearchInput label={t('branches.search')} value={params.values.q} onChange={(q) => params.update({ q })} />
        }
        filters={
          canFilterStatus && (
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
          )
        }
        end={<ColumnsMenu columns={columns} />}
      />

      {branches && branches.length > 0 && (
        <DataTable
          columns={columns}
          label={t('nav.branches')}
          sort={params.values.sort}
          sortFallback={BRANCH_SORT}
          onSort={(sort) => params.update({ sort })}
          stale={list.isPlaceholderData}
          onRowEnter={canManage ? (branch, opener) => setOpen({ kind: 'edit', branch, opener }) : undefined}
          footer={<ListPager list={list} paging={params} />}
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

      <ListStatus list={list} paging={params} columns={6} pager={false} />

      {open?.kind === 'edit' && (
        <BranchForm branch={open.branch} returnFocus={open.opener} onClose={() => setOpen(null)} />
      )}
      {open?.kind === 'close' && open.branch && (
        <DeactivateDialog
          branch={open.branch}
          returnFocus={open.opener}
          onClose={() => setOpen(null)}
          onConfirm={() => toggle.mutate({ id: open.branch!.id, active: false, name: open.branch!.name })}
        />
      )}
    </div>
  )
}
