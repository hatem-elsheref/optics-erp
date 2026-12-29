import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { VariantLabel } from '@/components/VariantLabel'
import { compareMoney, formatMoney } from '@/lib/money'
import { receiptState, type ReceiptRow } from '@/lib/suppliers'
import { cn } from '@/lib/utils'
import { productPath } from '@/lib/variants'

import type { ItemSummary } from './api'

/** An amount, left to right and tabular in both languages ("1,250.00", "−5.50"). */
export function Money({ value, className }: { value: string; className?: string }) {
  return (
    <span dir="ltr" className={cn('tabular-nums whitespace-nowrap', className)}>
      {formatMoney(value)}
    </span>
  )
}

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

const TONES = { unpaid: 'warning', partial: 'primary', paid: 'success', returned: 'neutral' } as const

/** A posted receipt's payment badge; a receipt whose goods all went back says "returned", not "paid". */
export function ReceiptStateBadge({ receipt }: { receipt: Pick<ReceiptRow, 'payment_status' | 'returned' | 'total'> }) {
  const { t } = useTranslation()
  const state = receiptState(receipt)
  if (state === null) return null
  return <Badge tone={TONES[state]}>{t(`suppliers.receipts.states.${state}`)}</Badge>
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
