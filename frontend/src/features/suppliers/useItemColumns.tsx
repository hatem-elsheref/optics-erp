import { useTranslation } from 'react-i18next'

import type { Column } from '@/components/data/columns'
import { EmptyValue } from '@/components/ui/empty-value'
import { dayLabel } from '@/lib/time'
import { moneyHeader } from '@/lib/moneyHeader'

import type { ItemPrice, PurchasedItem, PurchasedMonth } from './api'
import { useSeesCosts } from './format'
import { Item, Money } from './Money'

const money = (value: string | undefined) => (value === undefined ? <EmptyValue /> : <Money value={value} />)

const monthLabel = (month: string, language: string) => {
  const [year, number] = month.split('-').map(Number) as [number, number]
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, number - 1, 1)))
}

export function useMonthColumns(): Column<PurchasedMonth>[] {
  const { t, i18n } = useTranslation()
  const costs = useSeesCosts()
  return [
    {
      id: 'month',
      header: t('suppliers.purchases.month'),
      card: 'title',
      cell: (row) => monthLabel(row.month, i18n.language),
    },
    { id: 'receipts', header: t('suppliers.purchases.receipts'), numeric: true, cell: (row) => row.receipts },
    { id: 'quantity', header: t('suppliers.purchases.quantity'), numeric: true, cell: (row) => row.quantity },
    ...(costs
      ? [
          {
            id: 'value',
            header: moneyHeader(t, t('suppliers.purchases.value')),
            numeric: true,
            cell: (row: PurchasedMonth) => money(row.value),
          },
        ]
      : []),
  ]
}

export function useItemColumns(): Column<PurchasedItem>[] {
  const { t, i18n } = useTranslation()
  const costs = useSeesCosts()
  return [
    { id: 'item', header: t('suppliers.purchases.item'), card: 'title', cell: (row) => <Item row={row} /> },
    { id: 'quantity', header: t('suppliers.purchases.quantity'), numeric: true, cell: (row) => row.quantity },
    ...(costs
      ? [
          {
            id: 'last_cost',
            header: moneyHeader(t, t('suppliers.purchases.lastCost')),
            numeric: true,
            cell: (row: PurchasedItem) => money(row.last_unit_cost),
          },
          {
            id: 'value',
            header: moneyHeader(t, t('suppliers.purchases.value')),
            numeric: true,
            cell: (row: PurchasedItem) => money(row.value),
          },
        ]
      : []),
    {
      id: 'last_received',
      header: t('suppliers.purchases.lastReceived'),
      hideBelow: 'sm',
      className: 'whitespace-nowrap text-muted-foreground',
      cell: (row) => dayLabel(i18n.language, row.last_received_on),
    },
  ]
}

export function usePriceColumns(): Column<ItemPrice>[] {
  const { t, i18n } = useTranslation()
  return [
    { id: 'item', header: t('suppliers.prices.item'), card: 'title', cell: (row) => <Item row={row} /> },
    {
      id: 'last_cost',
      header: moneyHeader(t, t('suppliers.prices.lastCost')),
      numeric: true,
      cell: (row) => <Money value={row.last_unit_cost} className="font-medium" />,
    },
    {
      id: 'last_received',
      header: t('suppliers.prices.lastReceived'),
      className: 'whitespace-nowrap text-muted-foreground',
      cell: (row) => dayLabel(i18n.language, row.last_received_on),
    },
  ]
}
