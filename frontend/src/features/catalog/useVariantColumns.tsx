import { useTranslation } from 'react-i18next'

import { StockDot } from '@/components/StockDot'
import type { Column } from '@/components/data/columns'
import { RowActions, type RowAction } from '@/components/data/RowActions'
import { VariantLabel } from '@/components/VariantLabel'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyValue } from '@/components/ui/empty-value'
import { formatMoney } from '@/lib/money'
import { moneyHeader } from '@/lib/moneyHeader'

import type { Product, Variant } from './api'
import { variantName } from './format'

type Options = {
  product: Product
  selected: ReadonlySet<string>
  onSelect: (id: string, on: boolean) => void
  /** The ⋮ menu; absent for someone who may not change products. */
  actions?: (variant: Variant) => RowAction[]
}

/** A variant row: pick it, what it is, barcode, price, and what this branch holds against its reorder point. */
export function useVariantColumns({ product, selected, onSelect, actions }: Options): Column<Variant>[] {
  const { t, i18n } = useTranslation()
  const name = (variant: Variant) => variantName(variant, product.kind, t('catalog.variants.default'))

  const columns: Column<Variant>[] = [
    {
      id: 'select',
      header: t('catalog.variants.select'),
      srHeader: true,
      card: 'end',
      className: 'w-10',
      cell: (variant) => (
        <Checkbox
          aria-label={t('catalog.variants.selectOne', { name: `${name(variant)} ${variant.sku}` })}
          checked={selected.has(variant.id)}
          onCheckedChange={(on) => onSelect(variant.id, on === true)}
        />
      ),
    },
    {
      id: 'label',
      header: t('catalog.variants.label'),
      card: 'title',
      cell: (variant) => (
        <div className="flex min-w-0 items-center gap-2">
          <div className="min-w-0 leading-tight">
            <span className="block font-medium tabular-nums">
              <VariantLabel variant={variant} kind={product.kind} />
            </span>
            <span dir="ltr" className="block text-xs text-muted-foreground tabular-nums">
              {variant.sku}
            </span>
          </div>
          {variant.archived_at && <Badge tone="neutral">{t('catalog.archived')}</Badge>}
        </div>
      ),
    },
    {
      id: 'barcode',
      header: t('catalog.variants.barcode'),
      hideable: true,
      cell: (variant) =>
        variant.barcode ? (
          <span dir="ltr" className="font-mono text-xs tabular-nums">
            {variant.barcode}
          </span>
        ) : (
          <EmptyValue />
        ),
    },
    {
      id: 'price',
      header: moneyHeader(t, t('catalog.price')),
      numeric: true,
      hideable: true,
      cell: (variant) => formatMoney(variant.price, i18n.language),
    },
    {
      id: 'quantity',
      header: t('catalog.stockHere'),
      hideable: true,
      cell: ({ quantity_here: quantity, stock_status: status }) =>
        status ? <StockDot status={status} quantity={quantity} words={status === 'low'} /> : <EmptyValue />,
    },
    {
      id: 'reorder',
      header: t('catalog.reorderPoint'),
      numeric: true,
      hideBelow: 'md',
      hideable: true,
      cell: (variant) => variant.reorder_point ?? product.reorder_point ?? <EmptyValue />,
    },
  ]
  if (actions) {
    columns.push({
      id: 'actions',
      header: t('catalog.variants.actions'),
      srHeader: true,
      card: 'end',
      className: 'w-12 px-2 text-end',
      cell: (variant) => (
        <RowActions label={t('list.rowActions', { name: name(variant) })} actions={actions(variant)} />
      ),
    })
  }
  return columns
}
