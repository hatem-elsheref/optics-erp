import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { StaleBar, TableFooter } from '@/components/data/TableChrome'
import { look } from '@/components/data/tableLook'
import { TableCell, TableHead } from '@/components/ui/table'
import { receiptPath, returnPath } from '@/lib/suppliers'
import { dayLabel } from '@/lib/time'
import { cn } from '@/lib/utils'
import { moneyHeader } from '@/lib/moneyHeader'

import type { StatementLine, StatementPage } from './api'
import { Money } from './Money'

type Props = { page: StatementPage; stale: boolean; footer: ReactNode }

/** A line's document number; a receipt or a return opens on its own page. */
function DocumentNumber({ line }: { line: StatementLine }) {
  const className = 'block self-start font-mono text-xs text-muted-foreground'
  const to =
    line.source.type === 'goods_receipt'
      ? receiptPath(line.source)
      : line.source.type === 'supplier_return'
        ? returnPath(line.source)
        : null
  if (!to)
    return (
      <span dir="ltr" className={className}>
        {line.number}
      </span>
    )
  return (
    <Link to={to} dir="ltr" className={`${className} transition-colors hover:text-primary`}>
      {line.number}
    </Link>
  )
}

/** On a phone debit and credit fold into one signed column (+ the shop owes more, − less) and the date joins the entry. */
function Movement({ line }: { line: StatementLine }) {
  return <Money value={line.credit ?? `-${line.debit ?? '0'}`} />
}

/**
 * The statement's rows, oldest first: "brought forward" before the first page's rows and the closing balance after
 * the last page's, so a printed or read page adds up on its own.
 */
export function StatementTable({ page, stale, footer }: Props) {
  const { t, i18n } = useTranslation()
  const { meta, data } = page
  const first = meta.current_page === 1
  const last = meta.current_page >= meta.last_page
  const summary = 'bg-muted/40 font-medium hover:bg-muted/40'

  const total = (label: string, value: string) => (
    <tr className={cn(look.row, summary)}>
      <TableCell colSpan={2} className="max-sm:hidden">
        {label}
      </TableCell>
      <TableCell className="sm:hidden">{label}</TableCell>
      <TableCell className="max-md:hidden" />
      <TableCell className="max-sm:hidden" />
      <TableCell className="max-sm:hidden" />
      <TableCell className="sm:hidden" />
      <TableCell numeric>
        <Money value={value} className="font-bold" />
      </TableCell>
    </tr>
  )

  return (
    <div data-slot="table-box" className={look.box}>
      {stale && <StaleBar />}
      <table aria-label={t('suppliers.page.tabs.statement')} aria-busy={stale || undefined} className={look.table}>
        <thead className={look.head}>
          <tr className={look.headRow}>
            <TableHead className="max-sm:hidden">{t('suppliers.statement.date')}</TableHead>
            <TableHead>{t('suppliers.statement.type')}</TableHead>
            <TableHead className="max-md:hidden">{t('suppliers.statement.branch')}</TableHead>
            <TableHead numeric className="max-sm:hidden">
              {moneyHeader(t, t('suppliers.statement.debit'))}
            </TableHead>
            <TableHead numeric className="max-sm:hidden">
              {moneyHeader(t, t('suppliers.statement.credit'))}
            </TableHead>
            <TableHead numeric className="sm:hidden">
              {moneyHeader(t, t('suppliers.payments.amount'))}
            </TableHead>
            <TableHead numeric>{moneyHeader(t, t('suppliers.statement.balance'))}</TableHead>
          </tr>
        </thead>
        <tbody className={cn(look.body, stale && 'opacity-55')}>
          {first && total(t('suppliers.statement.opening'), meta.opening_balance)}
          {data.length === 0 && (
            <tr className={look.row}>
              <TableCell colSpan={7} className="text-center text-muted-foreground">
                {t('suppliers.statement.empty')}
              </TableCell>
            </tr>
          )}
          {data.map((line) => (
            <tr key={line.id} className={look.row}>
              <TableCell className="whitespace-nowrap max-sm:hidden">{dayLabel(i18n.language, line.date)}</TableCell>
              <TableCell>
                <span className="block text-xs text-muted-foreground sm:hidden">
                  {dayLabel(i18n.language, line.date)}
                </span>
                <span className="block">{t(`suppliers.statement.types.${line.type}`)}</span>
                {line.number && <DocumentNumber line={line} />}
                <span className="block text-xs text-muted-foreground md:hidden">
                  {line.branch?.name ?? t('suppliers.statement.shopWide')}
                </span>
              </TableCell>
              <TableCell className="text-muted-foreground max-md:hidden">
                {line.branch?.name ?? t('suppliers.statement.shopWide')}
              </TableCell>
              <TableCell numeric className="max-sm:hidden">
                {line.debit && <Money value={line.debit} />}
              </TableCell>
              <TableCell numeric className="max-sm:hidden">
                {line.credit && <Money value={line.credit} />}
              </TableCell>
              <TableCell numeric className="sm:hidden">
                <Movement line={line} />
              </TableCell>
              <TableCell numeric>
                <Money value={line.balance} className="font-medium" />
              </TableCell>
            </tr>
          ))}
          {last && total(t('suppliers.statement.closing'), meta.closing_balance)}
        </tbody>
      </table>
      {meta.total > 0 && <TableFooter>{footer}</TableFooter>}
    </div>
  )
}
