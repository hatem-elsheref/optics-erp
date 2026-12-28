import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { Column } from '@/components/data/columns'
import { dayLabel } from '@/lib/time'

import type { AdjustmentRow } from './api'
import { adjustmentPath } from './useAdjustmentForm'

/** A saved adjustment: its number (opens it), why, the day, who, and how many lines. */
export function useAdjustmentColumns(): Column<AdjustmentRow>[] {
  const { t, i18n } = useTranslation()

  return [
    {
      id: 'number',
      header: t('adjustment.number'),
      card: 'title',
      cell: (row) => (
        <Link
          to={adjustmentPath(row.id)}
          dir="ltr"
          className="font-mono text-xs whitespace-nowrap underline-offset-4 hover:text-primary hover:underline"
        >
          {row.number}
        </Link>
      ),
    },
    { id: 'reason', header: t('adjustment.reason'), cell: (row) => t(`adjustment.reasons.${row.reason}`) },
    {
      id: 'date',
      header: t('adjustment.date'),
      className: 'whitespace-nowrap',
      cell: (row) => dayLabel(i18n.language, row.adjusted_on),
    },
    {
      id: 'user',
      header: t('adjustment.user'),
      hideBelow: 'sm',
      hideable: true,
      cell: (row) => <bdi>{row.user.name}</bdi>,
    },
    { id: 'lines', header: t('adjustment.linesCount'), numeric: true, cell: (row) => row.lines_count },
  ]
}
