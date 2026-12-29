import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { Column } from '@/components/data/columns'
import { Money } from '@/components/Money'
import { receiptPath, type ReceiptRow } from '@/lib/suppliers'
import { dayLabel } from '@/lib/time'
import { moneyHeader } from '@/lib/moneyHeader'

import { ReceiptStatus } from './ReceiptStatus'

/** The receipts list; the branch column only when every branch is listed. */
export function useReceiptColumns(allBranches: boolean): Column<ReceiptRow>[] {
  const { t, i18n } = useTranslation()
  return [
    {
      id: 'number',
      header: t('purchases.columns.number'),
      card: 'title',
      cell: (row) => (
        <Link to={receiptPath(row)} className="font-medium transition-colors hover:text-primary">
          {row.number ? (
            <span dir="ltr" className="font-mono text-xs whitespace-nowrap">
              {row.number}
            </span>
          ) : (
            t('purchases.view.draft')
          )}
        </Link>
      ),
    },
    {
      id: 'received_on',
      header: t('purchases.columns.date'),
      sort: 'received_on',
      className: 'whitespace-nowrap',
      cell: (row) => dayLabel(i18n.language, row.received_on),
    },
    { id: 'supplier', header: t('purchases.columns.supplier'), cell: (row) => <bdi>{row.supplier.name}</bdi> },
    {
      id: 'invoice',
      header: t('purchases.columns.invoiceNo'),
      hideBelow: 'md',
      hideable: true,
      cell: (row) =>
        row.supplier_invoice_no ? (
          <span dir="ltr" className="font-mono text-xs">
            {row.supplier_invoice_no}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    ...(allBranches
      ? [
          {
            id: 'branch',
            header: t('purchases.columns.branch'),
            hideBelow: 'lg',
            className: 'text-muted-foreground',
            cell: (row: ReceiptRow) => <bdi>{row.branch.name}</bdi>,
          } satisfies Column<ReceiptRow>,
        ]
      : []),
    {
      id: 'lines',
      header: t('purchases.columns.lines'),
      numeric: true,
      hideBelow: 'lg',
      hideable: true,
      cell: (row) => <span dir="ltr">{row.lines_count}</span>,
    },
    {
      id: 'total',
      header: moneyHeader(t, t('purchases.columns.total')),
      numeric: true,
      sort: 'total',
      cell: (row) => <Money value={row.total} className="font-medium" />,
    },
    {
      id: 'left',
      header: moneyHeader(t, t('purchases.columns.left')),
      numeric: true,
      hideBelow: 'sm',
      hideable: true,
      cell: (row) =>
        row.status === 'posted' ? <Money value={row.left} /> : <span className="text-muted-foreground">—</span>,
    },
    { id: 'state', header: t('purchases.columns.state'), cell: (row) => <ReceiptStatus receipt={row} /> },
  ]
}
