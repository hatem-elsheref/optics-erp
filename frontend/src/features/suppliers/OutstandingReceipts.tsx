import { CircleCheckIcon, CloudOffIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { errorMessage } from '@/api/errors'
import { Pager } from '@/components/data/Pager'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { RowsSkeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { compareMoney } from '@/lib/money'
import { receiptPath } from '@/lib/suppliers'
import { dayLabel } from '@/lib/time'
import { moneyHeader } from '@/lib/moneyHeader'

import { useOutstanding } from './accountHooks'
import { Money, ReceiptStateBadge } from './Money'

const PER_PAGE = 10

/** Posted receipts with something left, every branch, oldest first; what is left on all of them in the heading. */
export function OutstandingReceipts({ supplierId }: { supplierId: string }) {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState(1)
  const list = useOutstanding(supplierId, { page: String(page), per_page: String(PER_PAGE) })
  const rows = list.data?.data

  return (
    <section aria-labelledby="outstanding" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="outstanding" className="text-base font-bold">
          {t('suppliers.overview.outstanding')}
        </h2>
        {list.data && compareMoney(list.data.meta.left, '0') === 1 && (
          <p className="text-sm text-muted-foreground">
            {t('suppliers.overview.leftTotal')}{' '}
            <Money value={list.data.meta.left} className="font-bold text-foreground" />
          </p>
        )}
      </div>
      {list.isPending && <RowsSkeleton rows={3} />}
      {list.isError && !rows && (
        <EmptyState
          tone="danger"
          icon={CloudOffIcon}
          title={errorMessage(list.error)}
          action={
            <Button variant="outline" onClick={() => void list.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      )}
      {rows?.length === 0 && (
        <EmptyState
          icon={CircleCheckIcon}
          title={t('suppliers.overview.noOutstanding')}
          description={t('suppliers.overview.noOutstandingHint')}
        />
      )}
      {/* A narrow card beside the supplier's details: total, paid and branch only where the screen is wide. */}
      {rows && rows.length > 0 && (
        <Table aria-label={t('suppliers.overview.outstanding')} className={list.isPlaceholderData ? 'opacity-60' : ''}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('suppliers.receipts.number')}</TableHead>
              <TableHead>{t('suppliers.receipts.date')}</TableHead>
              <TableHead className="max-2xl:hidden">{t('suppliers.receipts.branch')}</TableHead>
              <TableHead numeric className="max-2xl:hidden">
                {moneyHeader(t, t('suppliers.receipts.total'))}
              </TableHead>
              <TableHead numeric className="max-2xl:hidden">
                {moneyHeader(t, t('suppliers.receipts.paid'))}
              </TableHead>
              <TableHead numeric>{moneyHeader(t, t('suppliers.receipts.left'))}</TableHead>
              <TableHead className="max-sm:hidden">{t('suppliers.receipts.state')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((receipt) => (
              <TableRow key={receipt.id}>
                <TableCell>
                  <Link
                    to={receiptPath(receipt)}
                    dir="ltr"
                    className="font-mono text-xs whitespace-nowrap transition-colors hover:text-primary"
                  >
                    {receipt.number}
                  </Link>
                </TableCell>
                <TableCell className="whitespace-nowrap">{dayLabel(i18n.language, receipt.received_on)}</TableCell>
                <TableCell className="text-muted-foreground max-2xl:hidden">{receipt.branch.name}</TableCell>
                <TableCell numeric className="max-2xl:hidden">
                  <Money value={receipt.total} />
                </TableCell>
                <TableCell numeric className="max-2xl:hidden">
                  <Money value={receipt.paid} />
                </TableCell>
                <TableCell numeric>
                  <Money value={receipt.left} className="font-medium" />
                </TableCell>
                <TableCell className="max-sm:hidden">
                  <ReceiptStateBadge receipt={receipt} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {list.data && list.data.meta.last_page > 1 && (
        <Pager
          meta={list.data.meta}
          onPage={setPage}
          perPage={PER_PAGE}
          onPerPage={() => undefined}
          busy={list.isFetching && list.isPlaceholderData}
          fixedSize
        />
      )}
    </section>
  )
}
