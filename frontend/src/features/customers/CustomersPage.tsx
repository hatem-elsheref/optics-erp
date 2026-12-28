import { ContactRoundIcon, PlusIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'

import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { ListEmpty } from '@/components/data/ListEmpty'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'
import { useListParams } from '@/lib/useListParams'

import { CUSTOMER_FILTERS, CUSTOMER_SORT, type CustomerRow } from './api'
import { ArchiveDialog } from './ArchiveDialog'
import { CustomerForm } from './CustomerForm'
import { useCustomerColumns } from './CustomerTable'
import { CustomerToolbar } from './CustomerToolbar'
import { customerPath, looksLikePhone } from './format'
import { useCustomers, useSetCustomerArchived } from './hooks'

/** The open sheet or confirmation, and what opened it. */
type Open = { kind: 'add'; opener: HTMLElement } | { kind: 'archive'; customer: CustomerRow; opener: HTMLElement }

const rowId = (customer: CustomerRow) => customer.id

/** The counter's customer list: find someone, or add them. The route asks for `customers.view`. */
export function CustomersPage() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const branchId = useActiveBranch()
  const [open, setOpen] = useState<Open | null>(null)
  const params = useListParams(CUSTOMER_FILTERS)
  const list = useCustomers(params.request)
  const customers = list.data?.data
  const archive = useSetCustomerArchived()
  const canManage = can('customers.manage')
  const addButton = useRef<HTMLButtonElement>(null)
  const filtered = params.isFiltered()
  const clear = () => params.clear(['sort'])

  const columns = useColumns(
    'customers',
    useCustomerColumns({
      onArchive: (customer, opener) => {
        if (archive.isPending || branchId === null) return
        if (customer.archived_at === null) setOpen({ kind: 'archive', customer, opener })
        else archive.mutate({ id: customer.id, name: customer.name, archived: false, branchId })
      },
      busy: archive.isPending,
    }),
    customers ?? [],
    rowId,
  )

  // Sent here to add someone (the command palette): open the form once, as if the button was pressed.
  const asked = (location.state as { add?: boolean } | null)?.add === true
  useEffect(() => {
    if (!asked || !addButton.current) return
    setOpen({ kind: 'add', opener: addButton.current })
    void navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null })
  }, [asked, location.pathname, location.search, navigate])

  // What was searched for and not found is who is being added.
  const typed = params.values.q.trim()
  const initial = typed ? (looksLikePhone(typed) ? { mobile: typed } : { name: typed }) : undefined

  const add = canManage && (
    <Button
      ref={addButton}
      data-new-item
      aria-keyshortcuts="n"
      onClick={(event) => setOpen({ kind: 'add', opener: event.currentTarget })}
    >
      <PlusIcon aria-hidden />
      {t('customers.add')}
    </Button>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={t('nav.customers')} description={t('customers.description')} actions={add} />
      <CustomerToolbar params={params} filtered={filtered} onClear={clear} columns={columns} />

      {customers && customers.length > 0 && (
        <DataTable
          columns={columns}
          label={t('nav.customers')}
          sort={params.values.sort}
          sortFallback={CUSTOMER_SORT}
          onSort={(sort) => params.update({ sort })}
          stale={list.isPlaceholderData}
          onRowEnter={(customer) => void navigate(customerPath(customer))}
          cards
          footer={<ListPager list={list} paging={params} />}
        />
      )}
      {customers?.length === 0 && !list.isPlaceholderData && (
        <ListEmpty
          filtered={filtered}
          onClear={clear}
          icon={ContactRoundIcon}
          title={t('customers.empty')}
          description={t('customers.emptyHint')}
          action={add}
        />
      )}
      <ListStatus list={list} paging={params} columns={7} pager={false} />

      {open?.kind === 'add' && (
        <CustomerForm initial={initial} returnFocus={open.opener} onClose={() => setOpen(null)} />
      )}
      {open?.kind === 'archive' && (
        <ArchiveDialog
          name={open.customer.name}
          returnFocus={open.opener}
          onClose={() => setOpen(null)}
          onConfirm={() =>
            branchId !== null &&
            archive.mutate({ id: open.customer.id, name: open.customer.name, archived: true, branchId })
          }
        />
      )}
    </div>
  )
}
