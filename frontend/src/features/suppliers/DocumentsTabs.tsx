import type { UseQueryResult } from '@tanstack/react-query'
import { BanknoteIcon, Undo2Icon, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useColumns, type Column } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { EmptyState } from '@/components/ui/empty-state'
import type { Paged } from '@/lib/paging'
import { useListParams } from '@/lib/useListParams'

import { usePayments, useReturns } from './accountHooks'
import type { Payment, Supplier } from './api'
import { usePaymentColumns, useReturnColumns } from './usePaymentColumns'
import { VoidPaymentDialog } from './VoidPaymentDialog'

const PARAMS = [] as const
type Params = ReturnType<typeof useListParams<never>>

type ListProps<Row> = {
  list: UseQueryResult<Paged<Row>>
  params: Params
  table: string
  label: string
  columns: Column<Row>[]
  empty: string
  icon: LucideIcon
}

const rowId = (row: { id: string }) => row.id

/** A shop-wide document list narrowed to one supplier: table, pager, states. */
function Documents<Row extends { id: string }>({ list, params, table, label, columns, empty, icon }: ListProps<Row>) {
  const shown = useColumns(table, columns, list.data?.data ?? [], rowId)
  return (
    <div className="flex flex-col gap-4">
      {list.data && list.data.data.length > 0 && (
        <DataTable
          columns={shown}
          label={label}
          stale={list.isPlaceholderData}
          cards
          footer={<ListPager list={list} paging={params} />}
        />
      )}
      {list.data?.data.length === 0 && !list.isPlaceholderData && <EmptyState icon={icon} title={empty} />}
      <ListStatus list={list} paging={params} columns={6} pager={false} />
    </div>
  )
}

/** The supplier's payments, every branch; void from the branch that recorded one. */
export function PaymentsTab({ supplier }: { supplier: Supplier }) {
  const { t } = useTranslation()
  const params = useListParams(PARAMS)
  const list = usePayments(supplier.id, params.request)
  const [voiding, setVoiding] = useState<{ payment: Payment; opener: HTMLElement } | null>(null)
  const columns = usePaymentColumns((payment, opener) => setVoiding({ payment, opener }))

  return (
    <>
      <Documents
        list={list}
        params={params}
        table="supplier-payments"
        label={t('suppliers.page.tabs.payments')}
        columns={columns}
        empty={t('suppliers.payments.empty')}
        icon={BanknoteIcon}
      />
      {voiding && (
        <VoidPaymentDialog payment={voiding.payment} returnFocus={voiding.opener} onClose={() => setVoiding(null)} />
      )}
    </>
  )
}

/** What went back to the supplier, every branch. */
export function ReturnsTab({ supplier }: { supplier: Supplier }) {
  const { t } = useTranslation()
  const params = useListParams(PARAMS)
  const list = useReturns(supplier.id, params.request)
  return (
    <Documents
      list={list}
      params={params}
      table="supplier-returns"
      label={t('suppliers.page.tabs.returns')}
      columns={useReturnColumns()}
      empty={t('suppliers.returns.empty')}
      icon={Undo2Icon}
    />
  )
}
