import { ArrowRightIcon, CloudOffIcon, FileXIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { screens } from '@/components/layout/screens'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { RowsSkeleton } from '@/components/ui/skeleton'
import { supplierPath } from '@/lib/suppliers'
import { dayLabel } from '@/lib/time'

import type { Receipt } from './api'
import { useReceipt } from './hooks'
import { ReceiptActions } from './ReceiptActions'
import { ReceiptLinesTable } from './ReceiptLinesTable'
import { ReceiptReturns } from './ReceiptReturns'
import { ReceiptStatus } from './ReceiptStatus'
import { ReceiptSummary } from './ReceiptSummary'

/** `/purchases/:id`: one receipt, from any branch (a supplier's account is the shop's). */
export function ReceiptPage() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  const query = useReceipt(id)
  const receipt = query.data
  const missing = query.error instanceof ApiError && query.error.status === 404

  return (
    <div className="flex flex-col gap-5">
      <Button asChild variant="ghost" size="sm" className="self-start ps-2">
        <Link to={screens.purchases.path}>
          <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
          {t('nav.purchases')}
        </Link>
      </Button>
      {!receipt && query.isError && (
        <EmptyState
          tone={missing ? 'neutral' : 'danger'}
          icon={missing ? FileXIcon : CloudOffIcon}
          title={missing ? t('purchases.view.notFound') : errorMessage(query.error)}
        />
      )}
      {!receipt && !query.isError && <RowsSkeleton rows={4} rowClass="h-12 rounded-xl" />}
      {receipt && <ReceiptView key={receipt.id} receipt={receipt} />}
    </div>
  )
}

function ReceiptView({ receipt }: { receipt: Receipt }) {
  const { t, i18n } = useTranslation()
  // A refused post or void, by the line it names.
  const [problems, setProblems] = useState(new Map<number, string>())
  const title = receipt.number ?? t('purchases.view.draft')

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span dir={receipt.number ? 'ltr' : undefined}>{title}</span>
            <ReceiptStatus receipt={receipt} />
          </span>
        }
        description={
          <>
            <Link to={supplierPath(receipt.supplier)} className="font-medium text-foreground hover:text-primary">
              <bdi>{receipt.supplier.name}</bdi>
            </Link>{' '}
            · {dayLabel(i18n.language, receipt.received_on)} · <bdi>{receipt.branch.name}</bdi>
            {receipt.supplier_invoice_no && (
              <>
                {' '}
                · {t('purchases.view.invoice')}{' '}
                <span dir="ltr" className="font-mono text-xs">
                  {receipt.supplier_invoice_no}
                </span>
              </>
            )}
          </>
        }
        actions={<ReceiptActions receipt={receipt} onProblems={setProblems} />}
      />
      {receipt.status === 'void' && (
        <p className="rounded-2xl border border-destructive/30 bg-destructive/8 px-4 py-3 text-sm">
          {t('purchases.view.voidedBy', { name: receipt.voided_by?.name ?? '', reason: receipt.void_reason ?? '' })}
        </p>
      )}
      {receipt.note && (
        <p className="rounded-2xl border bg-card px-4 py-3 text-sm">
          <bdi>{receipt.note}</bdi>
        </p>
      )}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <ReceiptLinesTable receipt={receipt} problems={problems} />
        <div className="flex flex-col gap-5">
          <ReceiptSummary receipt={receipt} />
          {receipt.status !== 'draft' && <ReceiptReturns receiptId={receipt.id} />}
        </div>
      </div>
    </>
  )
}
