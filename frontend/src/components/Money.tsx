import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'

/** An amount, left to right and tabular in both languages ("1,250.00", "−5.50"). */
export function Money({ value, className }: { value: string; className?: string }) {
  return (
    <span dir="ltr" className={cn('tabular-nums whitespace-nowrap', className)}>
      {formatMoney(value)}
    </span>
  )
}
