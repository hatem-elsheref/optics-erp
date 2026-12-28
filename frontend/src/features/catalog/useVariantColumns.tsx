import { useTranslation } from 'react-i18next'

import type { Column } from '@/components/data/columns'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyValue } from '@/components/ui/empty-value'
import { formatMoney } from '@/lib/money'

import type { Product, StockRow, StockStatus, Variant } from './api'
import { variantName } from './format'
import { StockDot } from './StockDot'

type Options = {
  product: Product
  /** The active branch's levels by variant id; undefined while they are read. */
  levels: Map<string, StockRow> | undefined
  selected: ReadonlySet<string>
  onSelect: (id: string, on: boolean) => void
}

/** A variant row: pick it, what it is, barcode, price, and what this branch holds against its reorder point. */
export function useVariantColumns({ product, levels, selected, onSelect }: Options): Column<Variant>[] {
  const { t, i18n } = useTranslation()
  const name = (variant: Variant) => variantName(variant, product.kind, t('catalog.variants.default'))

  /** A variant that never moved here holds nothing and takes its own or the product's reorder point. */
  const here = (variant: Variant) => {
    const level = levels?.get(variant.id)
    return {
      quantity: level?.quantity ?? 0,
      status: level?.status ?? ('out' as StockStatus),
      reorderPoint: level ? level.reorder_point : (variant.reorder_point ?? product.reorder_point),
    }
  }

  return [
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
            <span dir="ltr" className="block font-medium tabular-nums">
              {name(variant)}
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
      header: t('catalog.price'),
      numeric: true,
      hideable: true,
      cell: (variant) => formatMoney(variant.price, i18n.language),
    },
    {
      id: 'quantity',
      header: t('catalog.stockHere'),
      hideable: true,
      cell: (variant) => {
        const { quantity, status } = here(variant)
        return levels ? <StockDot status={status} quantity={quantity} words={status === 'low'} /> : <EmptyValue />
      },
    },
    {
      id: 'reorder',
      header: t('catalog.reorderPoint'),
      numeric: true,
      hideBelow: 'md',
      hideable: true,
      cell: (variant) => here(variant).reorderPoint ?? <EmptyValue />,
    },
  ]
}
