import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Money } from '@/components/Money'
import { RowsSkeleton } from '@/components/ui/skeleton'
import { returnPath } from '@/lib/suppliers'
import { dayLabel } from '@/lib/time'

import { useReturnsList } from './hooks'

/** The returns made against this receipt, newest first (a receipt rarely has more than a few). */
export function ReceiptReturns({ receiptId }: { receiptId: string }) {
  const { t, i18n } = useTranslation()
  const list = useReturnsList({ goods_receipt_id: receiptId, page: '1', per_page: '50' })
  const rows = list.data?.data

  return (
    <section aria-labelledby="receipt-returns" className="flex h-fit flex-col gap-3 rounded-2xl border bg-card p-5">
      <h2 id="receipt-returns" className="text-base font-bold">
        {t('purchases.view.returns')}
      </h2>
      {list.isPending && <RowsSkeleton rows={2} rowClass="h-9 rounded-lg" />}
      {list.isError && !rows && <p className="text-sm text-destructive">{t('list.failedHint')}</p>}
      {rows?.length === 0 && <p className="text-sm text-muted-foreground">{t('purchases.view.noReturns')}</p>}
      {rows && rows.length > 0 && (
        <ul className="flex flex-col divide-y">
          {rows.map((row) => (
            <li key={row.id} className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <span className="flex min-w-0 flex-col">
                <Link
                  to={returnPath(row)}
                  dir="ltr"
                  className="self-start font-mono text-xs transition-colors hover:text-primary"
                >
                  {row.number}
                </Link>
                <span className="text-xs text-muted-foreground">{dayLabel(i18n.language, row.returned_on)}</span>
              </span>
              <Money value={row.total} className="text-sm font-medium" />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
