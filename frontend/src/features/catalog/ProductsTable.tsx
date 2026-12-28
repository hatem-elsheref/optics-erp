import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { Column } from '@/components/data/columns'
import { Badge } from '@/components/ui/badge'
import { formatMoney } from '@/lib/money'

import type { ProductRow, StockStatus } from './api'
import { productPath } from './format'
import { StockDot } from './StockDot'

/**
 * The product table: code, name and brand (opens the product), kind, price, the branch's stock, variants. A row only
 * says whether something is there; that it runs low is known when the list is filtered to low stock.
 */
export function useProductColumns(stockFilter: string): Column<ProductRow>[] {
  const { t, i18n } = useTranslation()
  const status = (product: ProductRow): StockStatus =>
    stockFilter === 'low' ? 'low' : product.quantity_here > 0 ? 'in' : 'out'

  return [
    {
      id: 'code',
      header: t('catalog.code'),
      hideBelow: 'lg',
      hideable: true,
      className: 'whitespace-nowrap text-xs text-muted-foreground',
      cell: (product) => (
        <span dir="ltr" className="tabular-nums">
          {product.code}
        </span>
      ),
    },
    {
      id: 'name',
      header: t('catalog.name'),
      card: 'title',
      cell: (product) => (
        <div className="flex min-w-0 items-center gap-2">
          <div className="min-w-0 leading-tight">
            <Link
              to={productPath(product)}
              className="block truncate font-medium underline-offset-4 hover:text-primary hover:underline"
            >
              <bdi>{product.name}</bdi>
            </Link>
            {product.brand && <bdi className="block text-xs text-muted-foreground">{product.brand.name}</bdi>}
          </div>
          {product.archived_at && <Badge tone="neutral">{t('catalog.archived')}</Badge>}
        </div>
      ),
    },
    {
      id: 'kind',
      header: t('catalog.kind'),
      hideBelow: 'sm',
      hideable: true,
      cell: (product) => <Badge tone="outline">{t(`catalog.kinds.${product.kind}`)}</Badge>,
    },
    {
      id: 'price',
      header: t('catalog.price'),
      numeric: true,
      hideable: true,
      cell: (product) => formatMoney(product.price, i18n.language),
    },
    {
      id: 'stock',
      header: t('catalog.stockHere'),
      hideable: true,
      cell: (product) =>
        product.stock_mode === 'ordered' ? (
          <span className="text-muted-foreground">{t('catalog.ordered')}</span>
        ) : (
          <StockDot status={status(product)} quantity={product.quantity_here} />
        ),
    },
    {
      id: 'variants',
      header: t('catalog.variantsCount'),
      numeric: true,
      hideBelow: 'md',
      hideable: true,
      cell: (product) => product.variants_count,
    },
  ]
}
