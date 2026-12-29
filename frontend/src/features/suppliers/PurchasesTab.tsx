import { PackageOpenIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useColumns, type Column } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { DataToolbar } from '@/components/data/DataToolbar'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { EmptyState } from '@/components/ui/empty-state'
import { Segmented } from '@/components/ui/segmented'
import { useListParams } from '@/lib/useListParams'

import { usePurchases } from './accountHooks'
import type { PurchasedItem, PurchasedMonth, Supplier } from './api'
import { useItemColumns, useMonthColumns } from './useItemColumns'

const PARAMS = ['group', 'from', 'to'] as const
type Params = ReturnType<typeof useListParams<(typeof PARAMS)[number]>>

const monthId = (row: PurchasedMonth) => row.month
const itemId = (row: PurchasedItem) => row.variant.id

/** One grouping's rows: the table, its pager, its states. */
function Rows<Row extends object>(props: {
  supplierId: string
  params: Params
  group: 'month' | 'item'
  table: string
  columns: Column<Row>[]
  rowId: (row: Row) => string
}) {
  const { t } = useTranslation()
  const { params, group } = props
  const list = usePurchases<Row>(props.supplierId, { ...params.request, group })
  const columns = useColumns(props.table, props.columns, list.data?.data ?? [], props.rowId)
  return (
    <>
      {list.data && list.data.data.length > 0 && (
        <DataTable
          columns={columns}
          label={t('suppliers.page.tabs.purchases')}
          stale={list.isPlaceholderData}
          cards
          footer={<ListPager list={list} paging={params} />}
        />
      )}
      {list.data?.data.length === 0 && !list.isPlaceholderData && (
        <EmptyState icon={PackageOpenIcon} title={t('suppliers.purchases.empty')} />
      )}
      <ListStatus list={list} paging={params} columns={4} pager={false} />
    </>
  )
}

const ByMonth = (props: { supplierId: string; params: Params }) => (
  <Rows {...props} group="month" table="supplier-months" columns={useMonthColumns()} rowId={monthId} />
)
const ByItem = (props: { supplierId: string; params: Params }) => (
  <Rows {...props} group="item" table="supplier-items" columns={useItemColumns()} rowId={itemId} />
)

/** What came in from this supplier, by month or by item, in a period. Posted receipts only; returns are not taken off. */
export function PurchasesTab({ supplier }: { supplier: Supplier }) {
  const { t } = useTranslation()
  const params = useListParams(PARAMS)
  const { group, from, to } = params.values
  const byItem = group === 'item'

  return (
    <div className="flex flex-col gap-4">
      <DataToolbar
        label={t('list.filters')}
        filtered={params.isFiltered(['group'])}
        activeFilters={from || to ? 1 : 0}
        onClear={() => params.clear(['group'])}
        filters={<DateRangePicker value={{ from, to }} onChange={(range) => params.update(range)} />}
        end={
          <Segmented
            label={t('suppliers.purchases.group')}
            value={byItem ? 'item' : ''}
            onChange={(next) => params.update({ group: next })}
            options={[
              { value: '', label: t('suppliers.purchases.byMonth') },
              { value: 'item', label: t('suppliers.purchases.byItem') },
            ]}
          />
        }
      />
      <p className="text-xs text-muted-foreground">{t('suppliers.purchases.note')}</p>
      {byItem ? (
        <ByItem supplierId={supplier.id} params={params} />
      ) : (
        <ByMonth supplierId={supplier.id} params={params} />
      )}
    </div>
  )
}
