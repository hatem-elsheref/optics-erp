import { TagIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { DataToolbar } from '@/components/data/DataToolbar'
import { ListEmpty } from '@/components/data/ListEmpty'
import { SearchInput } from '@/components/data/SearchInput'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { useListParams } from '@/lib/useListParams'

import { usePrices } from './accountHooks'
import type { ItemPrice, Supplier } from './api'
import { usePriceColumns } from './useItemColumns'

const PARAMS = ['q'] as const
const rowId = (row: ItemPrice) => row.variant_id

/** The last price paid this supplier per item, last bought first. Shown only to readers of costs. */
export function PricesTab({ supplier }: { supplier: Supplier }) {
  const { t } = useTranslation()
  const params = useListParams(PARAMS)
  const list = usePrices(supplier.id, params.request)
  const columns = useColumns('supplier-prices', usePriceColumns(), list.data?.data ?? [], rowId)
  const filtered = params.isFiltered()

  return (
    <div className="flex flex-col gap-4">
      <DataToolbar
        label={t('list.filters')}
        filtered={filtered}
        onClear={() => params.clear()}
        search={
          <SearchInput
            label={t('suppliers.prices.search')}
            placeholder={t('placeholders.priceSearch')}
            value={params.values.q}
            onChange={(q) => params.update({ q })}
            onEnter={(q) => params.update({ q })}
          />
        }
      />
      {list.data && list.data.data.length > 0 && (
        <DataTable
          columns={columns}
          label={t('suppliers.page.tabs.prices')}
          stale={list.isPlaceholderData}
          cards
          footer={<ListPager list={list} paging={params} />}
        />
      )}
      {list.data?.data.length === 0 && !list.isPlaceholderData && (
        <ListEmpty
          filtered={filtered}
          onClear={() => params.clear()}
          icon={TagIcon}
          title={t('suppliers.prices.empty')}
        />
      )}
      <ListStatus list={list} paging={params} columns={3} pager={false} />
    </div>
  )
}
