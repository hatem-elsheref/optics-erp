import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'
import type { StockStatus } from '@/lib/variants'

const TONE: Record<StockStatus, string> = { in: 'bg-success', low: 'bg-warning', out: 'bg-muted-foreground/50' }

/** A quantity with its status as a dot; the status is also in words (colour is never the only signal). */
export function StockDot({ status, quantity, words }: { status: StockStatus; quantity?: number; words?: boolean }) {
  const { t } = useTranslation()
  const name = t(`catalog.stockStatus.${status}`)
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap" title={name}>
      <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', TONE[status])} />
      {quantity !== undefined && <span className="tabular-nums">{quantity}</span>}
      <span className={words ? (status === 'low' ? 'text-warning' : 'text-muted-foreground') : 'sr-only'}>{name}</span>
    </span>
  )
}
