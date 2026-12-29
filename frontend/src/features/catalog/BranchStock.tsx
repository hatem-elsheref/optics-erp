import { CloudOffIcon, LayersIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { StockDot } from '@/components/StockDot'
import { errorMessage } from '@/api/errors'
import { useColumns, type Column } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { EmptyValue } from '@/components/ui/empty-value'
import { TableSkeleton } from '@/components/ui/skeleton'
import { formatMoney } from '@/lib/money'
import { useAuth } from '@/lib/session'
import { useListParams } from '@/lib/useListParams'
import { moneyHeader } from '@/lib/moneyHeader'

import type { BranchHolding, Product } from './api'
import { useVariantStock } from './hooks'
import { VariantPicker } from './VariantPicker'

const rowId = (row: BranchHolding) => row.branch.id
const PARAMS = ['variant'] as const

/** One variant in every branch the person may work in; cost and value with `costs.view`. */
export function BranchStock({ product }: { product: Product }) {
  const { t, i18n } = useTranslation()
  const { can } = useAuth()
  const params = useListParams(PARAMS)
  const variant = product.variants.find((v) => v.id === params.values.variant) ?? product.variants[0]
  const holdings = useVariantStock(variant?.id ?? '')

  const money = (value: string | undefined) =>
    value === undefined ? <EmptyValue /> : formatMoney(value, i18n.language)
  const costs: Column<BranchHolding>[] = [
    {
      id: 'avg_cost',
      header: moneyHeader(t, t('catalog.avgCost')),
      numeric: true,
      hideable: true,
      cell: (r) => money(r.avg_cost),
    },
    {
      id: 'value',
      header: moneyHeader(t, t('catalog.value')),
      numeric: true,
      hideable: true,
      cell: (r) => money(r.value),
    },
  ]
  const columns = useColumns<BranchHolding>(
    'product-branches',
    [
      { id: 'branch', header: t('catalog.branch'), card: 'title', cell: (r) => <bdi>{r.branch.name}</bdi> },
      { id: 'quantity', header: t('catalog.quantity'), numeric: true, cell: (r) => r.quantity },
      {
        id: 'location',
        header: t('stock.location'),
        hideable: true,
        cell: (r) => (r.location ? <span dir="auto">{r.location}</span> : <EmptyValue />),
      },
      {
        id: 'reorder',
        header: t('catalog.reorderPoint'),
        numeric: true,
        hideable: true,
        cell: (r) => r.reorder_point ?? <EmptyValue />,
      },
      { id: 'status', header: t('catalog.stockFilter'), cell: (r) => <StockDot status={r.status} words /> },
      ...(can('costs.view') ? costs : []),
    ],
    holdings.data ?? [],
    rowId,
  )

  if (!variant) return <EmptyState icon={LayersIcon} title={t('catalog.variants.empty')} />

  return (
    <div className="flex flex-col gap-3">
      {product.variants.length > 1 && (
        <VariantPicker product={product} value={variant.id} onChange={(id) => params.update({ variant: id })} />
      )}
      {holdings.data ? (
        <DataTable columns={columns} label={t('catalog.tabs.stock')} cards />
      ) : holdings.isError ? (
        <EmptyState
          tone="danger"
          icon={CloudOffIcon}
          title={errorMessage(holdings.error)}
          description={t('list.failedHint')}
          action={
            <Button variant="outline" onClick={() => void holdings.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : (
        <TableSkeleton columns={4} rows={2} />
      )}
    </div>
  )
}
