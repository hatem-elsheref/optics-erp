import { ArrowLeftRightIcon, BoxesIcon, HistoryIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'

import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { ListEmpty } from '@/components/data/ListEmpty'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { formatMoney } from '@/lib/money'
import { useAuth } from '@/lib/session'
import { useListParams } from '@/lib/useListParams'
import { productPath } from '@/lib/variants'

import { STOCK_FILTERS, type StockRow } from './api'
import { useStock, useStockValue } from './hooks'
import { ShelfForm } from './ShelfForm'
import { useStockColumns } from './StockTable'
import { StockToolbar } from './StockToolbar'

const rowId = (row: StockRow) => row.variant.id

/** The active branch's levels. The route asks for `products.view`; values need `costs.view`. */
export function StockPage() {
  const { t, i18n } = useTranslation()
  const { can, activeBranch } = useAuth()
  const navigate = useNavigate()
  const params = useListParams(STOCK_FILTERS)
  const list = useStock(params.request)
  const total = useStockValue(can('costs.view'))
  const rows = list.data?.data
  const [shelf, setShelf] = useState<{ row: StockRow; opener: HTMLElement } | null>(null)
  const columns = useColumns(
    'stock',
    useStockColumns((row, opener) => setShelf({ row, opener })),
    rows ?? [],
    rowId,
  )

  const adjust = can('stock.adjust') && (
    <Button asChild>
      <Link to="/stock/adjustments/new" data-new-item aria-keyshortcuts="n">
        <PlusIcon aria-hidden />
        {t('stock.adjust')}
      </Link>
    </Button>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={t('nav.stock')}
        description={t('stock.description', { branch: activeBranch?.name ?? '' })}
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/stock/transfers">
                <ArrowLeftRightIcon aria-hidden />
                {t('nav.transfers')}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/stock/adjustments">
                <HistoryIcon aria-hidden />
                {t('stock.adjustments')}
              </Link>
            </Button>
            {adjust}
          </>
        }
      />
      {total.data != null && (
        <p className="flex items-baseline gap-2 self-start rounded-2xl border bg-card px-4 py-3">
          <span className="text-sm text-muted-foreground">{t('stock.totalValue')}</span>
          <span className="text-xl font-extrabold tabular-nums">{formatMoney(total.data, i18n.language)}</span>
        </p>
      )}
      <StockToolbar params={params} columns={columns} counts={list.data?.meta.counts} />

      {rows && rows.length > 0 && (
        <DataTable
          columns={columns}
          label={t('nav.stock')}
          sort={params.values.sort}
          sortFallback="name"
          onSort={(sort) => params.update({ sort })}
          stale={list.isPlaceholderData}
          onRowEnter={(row) => void navigate(productPath(row.product))}
          cards
          footer={<ListPager list={list} paging={params} />}
        />
      )}
      {rows?.length === 0 && !list.isPlaceholderData && (
        <ListEmpty
          filtered={params.isFiltered()}
          onClear={() => params.clear(['sort'])}
          icon={BoxesIcon}
          title={t('stock.empty')}
          description={t('stock.emptyHint')}
          action={adjust}
        />
      )}
      <ListStatus list={list} paging={params} columns={5} pager={false} />
      {shelf && <ShelfForm row={shelf.row} returnFocus={shelf.opener} onClose={() => setShelf(null)} />}
    </div>
  )
}
