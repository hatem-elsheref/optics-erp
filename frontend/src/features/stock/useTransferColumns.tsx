import { ArrowDownLeftIcon, ArrowUpRightIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { Column } from '@/components/data/columns'
import { transferPath } from '@/lib/documentPaths'
import { useActiveBranch } from '@/lib/useActiveBranch'
import { cairoToday, dayLabel } from '@/lib/time'

import { type TransferRow } from './transferApi'
import { TransferStatusBadge } from './TransferStatusBadge'

/** A transfer of the active branch: its number (opens it), which way and with whom, the day, units and status. */
export function useTransferColumns(): Column<TransferRow>[] {
  const { t, i18n } = useTranslation()
  const branchId = useActiveBranch()

  return [
    {
      id: 'number',
      header: t('transfers.columns.number'),
      card: 'title',
      cell: (row) => (
        <Link
          to={transferPath(row.id)}
          dir="ltr"
          className="font-mono text-xs whitespace-nowrap transition-colors hover:text-primary"
        >
          {row.number}
        </Link>
      ),
    },
    {
      id: 'with',
      header: t('transfers.columns.with'),
      cell: (row) => {
        const incoming = row.to_branch.id === branchId
        const Icon = incoming ? ArrowDownLeftIcon : ArrowUpRightIcon
        return (
          <span className="inline-flex items-center gap-1.5">
            <Icon
              aria-hidden
              className={incoming ? 'size-4 text-primary' : 'size-4 text-muted-foreground'}
              strokeWidth={1.9}
            />
            <span className="text-muted-foreground">{incoming ? t('transfers.from') : t('transfers.to')}</span>
            <bdi className="font-medium">{incoming ? row.from_branch.name : row.to_branch.name}</bdi>
          </span>
        )
      },
    },
    {
      id: 'sent',
      header: t('transfers.columns.sentAt'),
      className: 'whitespace-nowrap',
      cell: (row) => dayLabel(i18n.language, cairoToday(new Date(row.sent_at))),
    },
    {
      id: 'by',
      header: t('transfers.columns.by'),
      hideBelow: 'md',
      hideable: true,
      cell: (row) => <bdi>{row.sent_by?.name ?? ''}</bdi>,
    },
    { id: 'quantity', header: t('transfers.columns.quantity'), numeric: true, cell: (row) => row.quantity },
    { id: 'status', header: t('transfers.columns.status'), cell: (row) => <TransferStatusBadge status={row.status} /> },
  ]
}
