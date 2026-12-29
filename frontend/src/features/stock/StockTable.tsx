import { PencilIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { Column } from '@/components/data/columns'
import { RowActions } from '@/components/data/RowActions'
import { StockDot } from '@/components/StockDot'
import { VariantLabel } from '@/components/VariantLabel'
import { EmptyValue } from '@/components/ui/empty-value'
import { formatMoney } from '@/lib/money'
import { useAuth } from '@/lib/session'
import { productPath } from '@/lib/variants'
import { moneyHeader } from '@/lib/moneyHeader'

import type { StockRow } from './api'

/** A variant in the branch: product (opens it), variant, quantity with its status, on its way here, reorder point, value. */
export function useStockColumns(onShelf: (row: StockRow, opener: HTMLElement) => void): Column<StockRow>[] {
  const { t, i18n } = useTranslation()
  const { can } = useAuth()

  const value: Column<StockRow> = {
    id: 'value',
    header: moneyHeader(t, t('stock.value')),
    numeric: true,
    hideable: true,
    cell: (row) => (row.value === undefined ? <EmptyValue /> : formatMoney(row.value, i18n.language)),
  }

  const actions: Column<StockRow> = {
    id: 'actions',
    header: t('stock.actions'),
    srHeader: true,
    className: 'w-12 px-2 text-end',
    cell: (row) => (
      <RowActions
        label={t('list.rowActions', { name: row.product.name })}
        actions={[{ label: t('stock.editShelf'), icon: PencilIcon, onSelect: (opener) => onShelf(row, opener) }]}
      />
    ),
  }

  return [
    {
      id: 'name',
      header: t('catalog.name'),
      card: 'title',
      sort: 'name',
      cell: ({ product }) => (
        <div className="min-w-0 leading-tight">
          <Link to={productPath(product)} className="block truncate font-medium transition-colors hover:text-primary">
            <bdi>{product.name}</bdi>
          </Link>
          {product.brand && <bdi className="block text-xs text-muted-foreground">{product.brand.name}</bdi>}
        </div>
      ),
    },
    {
      id: 'variant',
      header: t('catalog.variants.label'),
      cell: ({ variant, product }) => (
        <div className="leading-tight">
          <span className="block">
            <VariantLabel variant={variant} kind={product.kind} />
          </span>
          <span dir="ltr" className="block text-xs whitespace-nowrap text-muted-foreground tabular-nums">
            {variant.sku}
          </span>
        </div>
      ),
    },
    {
      id: 'barcode',
      header: t('catalog.variants.barcode'),
      hideBelow: 'lg',
      hideable: true,
      cell: ({ variant }) =>
        variant.barcode ? (
          <span dir="ltr" className="font-mono text-xs">
            {variant.barcode}
          </span>
        ) : (
          <EmptyValue />
        ),
    },
    {
      id: 'location',
      header: t('stock.location'),
      hideBelow: 'md',
      hideable: true,
      cell: (row) => (row.location ? <bdi>{row.location}</bdi> : <EmptyValue />),
    },
    {
      id: 'quantity',
      header: t('catalog.quantity'),
      sort: 'quantity',
      cell: (row) => <StockDot status={row.status} quantity={row.quantity} words={row.status === 'low'} />,
    },
    {
      id: 'inTransit',
      header: t('stock.inTransit'),
      numeric: true,
      hideable: true,
      // Sent here and not yet received: not part of the quantity.
      cell: (row) =>
        row.in_transit > 0 ? (
          <span dir="ltr" className="font-medium text-primary">
            +{row.in_transit}
          </span>
        ) : (
          <EmptyValue />
        ),
    },
    {
      id: 'reorder',
      header: t('catalog.reorderPoint'),
      numeric: true,
      hideBelow: 'md',
      hideable: true,
      cell: (row) => row.reorder_point ?? <EmptyValue />,
    },
    ...(can('costs.view') ? [value] : []),
    ...(can('stock.adjust') ? [actions] : []),
  ]
}
