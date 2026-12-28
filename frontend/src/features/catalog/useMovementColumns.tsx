import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { Column } from '@/components/data/columns'
import { EmptyValue } from '@/components/ui/empty-value'
import { label } from '@/lib/audit'
import { formatMoney } from '@/lib/money'
import { signed } from '@/lib/optical'
import { useAuth } from '@/lib/session'
import { occurredAtCairo } from '@/lib/time'

import type { Movement } from './api'

/** A movement row: when, what, how many and how many after, by whom and which document; costs with `costs.view`. */
export function useMovementColumns(): Column<Movement>[] {
  const { t, i18n } = useTranslation()
  const { can } = useAuth()
  const money = (value: string | undefined) =>
    value === undefined ? <EmptyValue /> : formatMoney(value, i18n.language)

  const costs: Column<Movement>[] = [
    { id: 'unit_cost', header: t('catalog.unitCost'), numeric: true, hideable: true, cell: (m) => money(m.unit_cost) },
    {
      id: 'avg_cost_after',
      header: t('catalog.avgCostAfter'),
      numeric: true,
      hideable: true,
      cell: (m) => money(m.avg_cost_after),
    },
  ]

  return [
    {
      id: 'type',
      header: t('catalog.movements.type'),
      card: 'title',
      cell: (m) => label(t, `catalog.movements.types.${m.type}`, m.type),
    },
    {
      id: 'when',
      header: t('catalog.movements.when'),
      className: 'whitespace-nowrap',
      cell: (m) => (
        <>
          <span className="block tabular-nums">{occurredAtCairo(m.occurred_at, i18n.language)}</span>
          {m.user && <bdi className="block text-xs text-muted-foreground">{m.user.name}</bdi>}
        </>
      ),
    },
    {
      id: 'quantity',
      header: t('catalog.quantity'),
      numeric: true,
      cell: (m) => <span dir="ltr">{signed(m.quantity)}</span>,
    },
    { id: 'after', header: t('catalog.movements.after'), numeric: true, cell: (m) => m.quantity_after },
    ...(can('costs.view') ? costs : []),
    {
      id: 'document',
      header: t('catalog.movements.document'),
      hideable: true,
      cell: (m) =>
        m.source.number || m.note ? (
          <>
            {m.source.number && m.source.type === 'stock_adjustment' && (
              <Link
                to={`/stock/adjustments/${m.source.id}`}
                dir="ltr"
                className="block font-mono text-xs whitespace-nowrap underline underline-offset-4 hover:text-primary"
              >
                {m.source.number}
              </Link>
            )}
            {m.note && <bdi className="block max-w-56 text-xs text-muted-foreground">{m.note}</bdi>}
          </>
        ) : (
          <EmptyValue />
        ),
    },
  ]
}
