import { Undo2Icon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'

import { useColumns, type Column } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { DataToolbar } from '@/components/data/DataToolbar'
import { FilterSelect } from '@/components/data/FilterSelect'
import { ListEmpty } from '@/components/data/ListEmpty'
import { SearchInput } from '@/components/data/SearchInput'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { Money } from '@/components/Money'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { receiptPath, returnPath, useAllSuppliers } from '@/lib/suppliers'
import { dayLabel } from '@/lib/time'
import { useListParams } from '@/lib/useListParams'
import { moneyHeader } from '@/lib/moneyHeader'

import { RETURN_FILTERS, type SupplierReturn } from './api'
import { useReturnsList } from './hooks'

const rowId = (row: SupplierReturn) => row.id
const code = (text: string | null) => (
  <span dir="ltr" className="font-mono text-xs whitespace-nowrap">
    {text}
  </span>
)

function useReturnColumns(): Column<SupplierReturn>[] {
  const { t, i18n } = useTranslation()
  return [
    {
      id: 'number',
      header: t('purchases.columns.number'),
      card: 'title',
      cell: (row) => (
        <Link to={returnPath(row)} className="transition-colors hover:text-primary">
          {code(row.number)}
        </Link>
      ),
    },
    { id: 'date', header: t('purchases.columns.date'), cell: (row) => dayLabel(i18n.language, row.returned_on) },
    { id: 'supplier', header: t('purchases.columns.supplier'), cell: (row) => <bdi>{row.supplier.name}</bdi> },
    {
      id: 'receipt',
      header: t('purchases.returns.receipt'),
      hideBelow: 'md',
      hideable: true,
      cell: (row) =>
        row.goods_receipt ? (
          <Link to={receiptPath(row.goods_receipt)} className="transition-colors hover:text-primary">
            {code(row.goods_receipt.number)}
          </Link>
        ) : (
          <span className="text-muted-foreground">{t('purchases.returns.unlinked')}</span>
        ),
    },
    {
      id: 'branch',
      header: t('purchases.columns.branch'),
      hideBelow: 'lg',
      hideable: true,
      className: 'text-muted-foreground',
      cell: (row) => <bdi>{row.branch.name}</bdi>,
    },
    {
      id: 'total',
      header: moneyHeader(t, t('purchases.columns.total')),
      numeric: true,
      cell: (row) => <Money value={row.total} className="font-medium" />,
    },
  ]
}

/** Returns to suppliers, every branch (a supplier's account is the shop's), newest first. */
export function ReturnsList({ add }: { add: ReactNode }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const params = useListParams(RETURN_FILTERS)
  const { values, update } = params
  const list = useReturnsList(params.request)
  const rows = list.data?.data
  const suppliers = useAllSuppliers()
  const columns = useColumns('supplier-returns', useReturnColumns(), rows ?? [], rowId)

  return (
    <>
      <DataToolbar
        label={t('list.filters')}
        filtered={params.isFiltered()}
        activeFilters={[values.supplier_id, values.from].filter(Boolean).length}
        onClear={() => params.clear()}
        search={
          <SearchInput
            label={t('purchases.returns.search')}
            placeholder={t('placeholders.returnSearch')}
            value={values.q}
            onChange={(q) => update({ q })}
          />
        }
        filters={
          <>
            <FilterSelect
              label={t('purchases.columns.supplier')}
              value={values.supplier_id}
              searchable
              options={(suppliers.data ?? []).map((supplier) => ({ value: supplier.id, label: supplier.name }))}
              onChange={(supplier_id) => update({ supplier_id })}
            />
            <DateRangePicker
              value={{ from: values.from, to: values.to }}
              onChange={(range) => update({ from: range.from ?? '', to: range.to ?? '' })}
            />
          </>
        }
      />
      {rows && rows.length > 0 && (
        <DataTable
          columns={columns}
          label={t('purchases.tabs.returns')}
          stale={list.isPlaceholderData}
          onRowEnter={(row) => void navigate(returnPath(row))}
          cards
          footer={<ListPager list={list} paging={params} />}
        />
      )}
      {rows?.length === 0 && !list.isPlaceholderData && (
        <ListEmpty
          filtered={params.isFiltered()}
          onClear={() => params.clear()}
          icon={Undo2Icon}
          title={t('purchases.returns.empty')}
          description={t('purchases.returns.emptyHint')}
          action={add}
        />
      )}
      <ListStatus list={list} paging={params} columns={5} pager={false} />
    </>
  )
}
