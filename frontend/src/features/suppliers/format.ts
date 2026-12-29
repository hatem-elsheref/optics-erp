import type { TFunction } from 'i18next'

import { compareMoney, formatMoney } from '@/lib/money'
import { useAuth } from '@/lib/session'
import type { Supplier } from '@/lib/suppliers'

export const supplierPath = (supplier: { id: string }) => `/suppliers/${supplier.id}`

/** An amount inside a sentence, kept whole and left to right in Arabic too (Unicode isolates). */
export const isolatedMoney = (value: string) => `\u2066${formatMoney(value)}\u2069`

/** Archiving is confirmed by name; a balance still owed is said, since archiving does not settle it. */
export function archiveBody(t: TFunction, supplier: Supplier) {
  const body = t('suppliers.archiveBody')
  // Only a balance known to be non-zero is said.
  const sign = compareMoney(supplier.balance, '0')
  if (sign === 0 || sign === null) return body
  return `${t('suppliers.archiveOwed', { amount: isolatedMoney(supplier.balance) })} ${body}`
}

/** Whether costs reach this reader (`value`, `last_unit_cost` are absent otherwise). */
export const useSeesCosts = () => {
  const { can } = useAuth()
  return can('purchases.manage') || can('costs.view')
}
