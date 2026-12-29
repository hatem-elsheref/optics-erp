import { PlusIcon, TruckIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { ListEmpty } from '@/components/data/ListEmpty'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'
import { useListParams } from '@/lib/useListParams'

import { SUPPLIER_FILTERS, SUPPLIER_SORT, type Supplier } from './api'
import { archiveBody, supplierPath } from './format'
import { useSetSupplierArchived, useSuppliers } from './hooks'
import { SupplierForm } from './SupplierForm'
import { useSupplierColumns } from './SuppliersTable'
import { SuppliersToolbar } from './SuppliersToolbar'

/** The open sheet or confirmation, and what opened it. */
type Open = { kind: 'add'; opener: HTMLElement } | { kind: 'archive'; supplier: Supplier; opener: HTMLElement }

const rowId = (supplier: Supplier) => supplier.id

/** Who the shop buys from and what it owes each. The route asks for `suppliers.view`. */
export function SuppliersPage() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const navigate = useNavigate()
  const branchId = useActiveBranch()
  const [open, setOpen] = useState<Open | null>(null)
  const params = useListParams(SUPPLIER_FILTERS)
  const list = useSuppliers(params.request)
  const suppliers = list.data?.data
  const archive = useSetSupplierArchived()
  const filtered = params.isFiltered()
  const clear = () => params.clear(['sort'])

  const columns = useColumns(
    'suppliers',
    useSupplierColumns({
      onArchive: (supplier, opener) => {
        if (archive.isPending || branchId === null) return
        if (supplier.archived_at === null) setOpen({ kind: 'archive', supplier, opener })
        else archive.mutate({ id: supplier.id, name: supplier.name, archived: false, branchId })
      },
      busy: archive.isPending,
    }),
    suppliers ?? [],
    rowId,
  )

  const add = can('suppliers.manage') && (
    <Button
      data-new-item
      aria-keyshortcuts="n"
      onClick={(event) => setOpen({ kind: 'add', opener: event.currentTarget })}
    >
      <PlusIcon aria-hidden />
      {t('suppliers.add')}
    </Button>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={t('nav.suppliers')} description={t('suppliers.description')} actions={add} />
      <SuppliersToolbar params={params} columns={columns} />

      {suppliers && suppliers.length > 0 && (
        <DataTable
          columns={columns}
          label={t('nav.suppliers')}
          sort={params.values.sort}
          sortFallback={SUPPLIER_SORT}
          onSort={(sort) => params.update({ sort: sort === SUPPLIER_SORT ? '' : sort })}
          stale={list.isPlaceholderData}
          onRowEnter={(supplier) => void navigate(supplierPath(supplier))}
          cards
          footer={<ListPager list={list} paging={params} />}
        />
      )}
      {suppliers?.length === 0 && !list.isPlaceholderData && (
        <ListEmpty
          filtered={filtered}
          onClear={clear}
          icon={TruckIcon}
          title={t('suppliers.empty')}
          description={t('suppliers.emptyHint')}
          action={add}
        />
      )}
      <ListStatus list={list} paging={params} columns={5} pager={false} />

      {open?.kind === 'add' && (
        <SupplierForm name={params.values.q.trim()} returnFocus={open.opener} onClose={() => setOpen(null)} />
      )}
      {open?.kind === 'archive' && (
        <ConfirmDialog
          title={t('suppliers.archiveTitle', { name: open.supplier.name })}
          body={archiveBody(t, open.supplier)}
          action={t('suppliers.archive')}
          returnFocus={open.opener}
          onClose={() => setOpen(null)}
          onConfirm={() =>
            branchId !== null &&
            archive.mutate({ id: open.supplier.id, name: open.supplier.name, archived: true, branchId })
          }
        />
      )}
    </div>
  )
}
