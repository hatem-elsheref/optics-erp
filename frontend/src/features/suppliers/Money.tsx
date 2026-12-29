import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Money } from '@/components/Money'
import { VariantLabel } from '@/components/VariantLabel'
import { compareMoney } from '@/lib/money'
import { cn } from '@/lib/utils'
import { productPath } from '@/lib/variants'

import type { ItemSummary } from './api'

export { Money } from '@/components/Money'
export { ReceiptStateBadge } from '@/components/ReceiptStateBadge'

/** A balance with its meaning: owed (the shop owes), in the shop's favour, or nothing. */
export function Balance({ value, className }: { value: string; className?: string }) {
  const { t } = useTranslation()
  // Not a number: no meaning is claimed, so "—" rather than "settled".
  const sign = compareMoney(value, '0')
  return (
    <span className={cn('inline-flex flex-col items-end leading-tight', className)}>
      <Money value={value} className={cn('font-medium', sign === -1 && 'text-success')} />
      <span className="text-xs text-muted-foreground">
        {sign === null ? '—' : t(sign > 0 ? 'suppliers.owed' : sign < 0 ? 'suppliers.credit' : 'suppliers.settled')}
      </span>
    </span>
  )
}

/** A bought item: the product (opens it) and its variant, left to right. */
export function Item({ row }: { row: ItemSummary }) {
  return (
    <div className="flex min-w-0 flex-col leading-tight">
      <Link to={productPath(row.product)} className="truncate font-medium transition-colors hover:text-primary">
        {row.product.name}
      </Link>
      <span className="block text-xs text-muted-foreground">
        <VariantLabel variant={row.variant} kind={row.product.kind} />
      </span>
    </div>
  )
}
