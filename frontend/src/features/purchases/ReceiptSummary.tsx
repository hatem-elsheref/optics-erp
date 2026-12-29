import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Money } from '@/components/Money'
import { compareMoney } from '@/lib/money'
import { cn } from '@/lib/utils'

import type { Receipt } from './api'

function Row({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3', strong && 'border-t pt-3')}>
      <dt className={strong ? 'font-medium' : 'text-sm text-muted-foreground'}>{label}</dt>
      <dd className={strong ? 'text-lg font-bold' : 'text-sm'}>{children}</dd>
    </div>
  )
}

/** The sums (money owed, shown with `suppliers.view`) and, once posted, what was paid, returned and is left. */
export function ReceiptSummary({ receipt }: { receipt: Receipt }) {
  const { t } = useTranslation()
  const posted = receipt.status === 'posted'
  const some = (value: string) => compareMoney(value, '0') === 1

  return (
    <section aria-labelledby="receipt-summary" className="flex h-fit flex-col gap-3 rounded-2xl border bg-card p-5">
      <h2 id="receipt-summary" className="text-base font-bold">
        {t('purchases.view.summary')}
      </h2>
      <dl className="flex flex-col gap-2.5">
        <Row label={t('purchases.view.subtotal')}>
          <Money value={receipt.subtotal} />
        </Row>
        {some(receipt.discount) && (
          <Row label={t('purchases.view.discount')}>
            <Money value={`-${receipt.discount}`} />
          </Row>
        )}
        {some(receipt.tax) && (
          <Row label={t('purchases.view.tax')}>
            <Money value={receipt.tax} />
          </Row>
        )}
        <Row label={t('purchases.view.total')} strong>
          <Money value={receipt.total} />
        </Row>
        {posted && (
          <>
            <Row label={t('purchases.view.paid')}>
              <Money value={receipt.paid} />
            </Row>
            {some(receipt.returned) && (
              <Row label={t('purchases.view.returned')}>
                <Money value={receipt.returned} />
              </Row>
            )}
            <Row label={t('purchases.view.left')} strong>
              <Money value={receipt.left} className={some(receipt.left) ? 'text-primary' : undefined} />
            </Row>
          </>
        )}
      </dl>
    </section>
  )
}
