import { BanknoteIcon, FileTextIcon, ScaleIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/session'
import { compareMoney } from '@/lib/money'
import { dayLabel } from '@/lib/time'
import { cn } from '@/lib/utils'

import type { Supplier } from './api'
import { Money } from './Money'
import { OutstandingReceipts } from './OutstandingReceipts'
import type { SupplierAction } from './SupplierHeader'

type Props = {
  supplier: Supplier
  act: (action: SupplierAction, opener: HTMLElement) => void
  onStatement: () => void
}

function Item({ label, children, ltr }: { label: string; children: ReactNode; ltr?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd dir={ltr ? 'ltr' : undefined} className={cn('text-sm break-words', ltr && 'text-start tabular-nums')}>
        {children || <span className="text-muted-foreground">—</span>}
      </dd>
    </div>
  )
}

/** The balance and what can be done about it, the receipts still open, and the supplier's details. */
export function SupplierOverview({ supplier, act, onStatement }: Props) {
  const { t, i18n } = useTranslation()
  const { can } = useAuth()
  // Not a number: no meaning is claimed ("—", never "settled").
  const sign = compareMoney(supplier.balance, '0')
  const hint = sign === null ? null : sign > 0 ? 'owedHint' : sign < 0 ? 'creditHint' : 'settledHint'

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-5">
        <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5 sm:p-6">
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">{t('suppliers.overview.balance')}</p>
            <Money
              value={supplier.balance}
              className={cn(
                'text-3xl font-extrabold tracking-tight',
                sign === 1 && 'text-primary',
                sign === -1 && 'text-success',
              )}
            />
            <p className="text-sm text-muted-foreground">{hint ? t(`suppliers.overview.${hint}`) : '—'}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {can('supplier_payments.create') && (
              <Button onClick={(event) => act('pay', event.currentTarget)}>
                <BanknoteIcon aria-hidden />
                {t('suppliers.overview.pay')}
              </Button>
            )}
            {can('suppliers.manage') && !supplier.opening_balance_set && (
              <Button variant="outline" onClick={(event) => act('opening', event.currentTarget)}>
                <ScaleIcon aria-hidden />
                {t('suppliers.overview.opening')}
              </Button>
            )}
            <Button variant="ghost" onClick={onStatement}>
              <FileTextIcon aria-hidden />
              {t('suppliers.overview.statement')}
            </Button>
          </div>
        </section>
        <OutstandingReceipts supplierId={supplier.id} />
      </div>
      <section aria-labelledby="supplier-details" className="h-fit rounded-2xl border bg-card p-5">
        <h2 id="supplier-details" className="mb-4 text-base font-bold">
          {t('suppliers.overview.details')}
        </h2>
        <dl className="flex flex-col gap-3">
          <Item label={t('suppliers.mobile')} ltr>
            {supplier.mobile}
          </Item>
          <Item label={t('suppliers.phoneAlt')} ltr>
            {supplier.phone_alt}
          </Item>
          <Item label={t('suppliers.address')}>{supplier.address}</Item>
          <Item label={t('suppliers.taxId')} ltr>
            {supplier.tax_id}
          </Item>
          <Item label={t('suppliers.lastActivity')}>
            {supplier.last_activity_on ? dayLabel(i18n.language, supplier.last_activity_on) : t('suppliers.never')}
          </Item>
          <Item label={t('suppliers.notes')}>{supplier.notes}</Item>
        </dl>
      </section>
    </div>
  )
}
