import { BanIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { Column } from '@/components/data/columns'
import { RowActions } from '@/components/data/RowActions'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/lib/session'
import { receiptPath, returnPath } from '@/lib/suppliers'
import { dayLabel } from '@/lib/time'
import { useActiveBranch } from '@/lib/useActiveBranch'
import { cn } from '@/lib/utils'
import { moneyHeader } from '@/lib/moneyHeader'

import type { Payment, SupplierReturn } from './api'
import { Money } from './Money'

const number = (value: string | null) => (
  <span dir="ltr" className="font-mono text-xs whitespace-nowrap">
    {value ?? '—'}
  </span>
)

/** Payments, newest first. Void sits behind ⋮ for payments of the active branch (the server finds no other). */
export function usePaymentColumns(onVoid: (payment: Payment, opener: HTMLElement) => void): Column<Payment>[] {
  const { t, i18n } = useTranslation()
  const { can } = useAuth()
  const branchId = useActiveBranch()
  const voidable = (payment: Payment) =>
    can('supplier_payments.create') && payment.status === 'posted' && payment.branch.id === branchId

  return [
    {
      id: 'number',
      header: t('suppliers.payments.number'),
      card: 'title',
      cell: (payment) => (
        <span className="inline-flex items-center gap-2">
          {number(payment.number)}
          {payment.status === 'void' && <Badge tone="danger">{t('suppliers.payments.voidedBadge')}</Badge>}
        </span>
      ),
    },
    {
      id: 'date',
      header: t('suppliers.payments.date'),
      className: 'whitespace-nowrap',
      cell: (payment) => dayLabel(i18n.language, payment.paid_on),
    },
    {
      id: 'method',
      header: t('suppliers.payments.method'),
      cell: (payment) => (
        <span className="flex flex-col leading-tight">
          {t(`paymentMethods.${payment.method}`)}
          {payment.cheque_no && payment.cheque_due_on && (
            <span className="text-xs text-muted-foreground">
              {t('suppliers.payments.cheque', {
                number: `\u2066${payment.cheque_no}\u2069`,
                date: dayLabel(i18n.language, payment.cheque_due_on),
              })}
            </span>
          )}
        </span>
      ),
    },
    {
      id: 'branch',
      header: t('suppliers.payments.branch'),
      hideBelow: 'md',
      hideable: true,
      className: 'text-muted-foreground',
      cell: (payment) => payment.branch.name,
    },
    {
      id: 'allocated',
      header: moneyHeader(t, t('suppliers.payments.allocated')),
      numeric: true,
      hideBelow: 'lg',
      hideable: true,
      cell: (payment) => <Money value={payment.allocated} className="text-muted-foreground" />,
    },
    {
      id: 'amount',
      header: moneyHeader(t, t('suppliers.payments.amount')),
      numeric: true,
      card: 'fact',
      cell: (payment) => (
        <Money
          value={payment.amount}
          className={cn('font-medium', payment.status === 'void' && 'line-through opacity-60')}
        />
      ),
    },
    {
      id: 'actions',
      header: t('suppliers.actions'),
      srHeader: true,
      card: 'end',
      className: 'w-12 px-2 text-end',
      cell: (payment) =>
        voidable(payment) && (
          <RowActions
            label={t('list.rowActions', { name: payment.number })}
            actions={[
              {
                label: t('suppliers.payments.void'),
                icon: BanIcon,
                destructive: true,
                onSelect: (opener) => onVoid(payment, opener),
              },
            ]}
          />
        ),
    },
  ]
}

/** Returns to this supplier, newest first; read only (they are made from the purchases screens). */
export function useReturnColumns(): Column<SupplierReturn>[] {
  const { t, i18n } = useTranslation()
  return [
    {
      id: 'number',
      header: t('suppliers.returns.number'),
      card: 'title',
      cell: (row) => (
        <Link to={returnPath(row)} className="transition-colors hover:text-primary">
          {number(row.number)}
        </Link>
      ),
    },
    {
      id: 'date',
      header: t('suppliers.returns.date'),
      className: 'whitespace-nowrap',
      cell: (row) => dayLabel(i18n.language, row.returned_on),
    },
    {
      id: 'receipt',
      header: t('suppliers.returns.receipt'),
      hideBelow: 'sm',
      cell: (row) =>
        row.goods_receipt ? (
          <Link to={receiptPath(row.goods_receipt)} className="transition-colors hover:text-primary">
            {number(row.goods_receipt.number)}
          </Link>
        ) : (
          <span className="text-muted-foreground">{t('suppliers.returns.unlinked')}</span>
        ),
    },
    {
      id: 'reason',
      header: t('suppliers.returns.reason'),
      hideBelow: 'md',
      hideable: true,
      className: 'max-w-64 truncate',
      cell: (row) => row.reason,
    },
    {
      id: 'branch',
      header: t('suppliers.returns.branch'),
      hideBelow: 'lg',
      hideable: true,
      className: 'text-muted-foreground',
      cell: (row) => row.branch.name,
    },
    {
      id: 'total',
      header: moneyHeader(t, t('suppliers.returns.total')),
      numeric: true,
      card: 'fact',
      cell: (row) => <Money value={row.total} className="font-medium" />,
    },
  ]
}
