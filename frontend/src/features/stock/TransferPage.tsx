import { ArrowLeftIcon, ArrowRightIcon, CloudOffIcon, FileXIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { screens } from '@/components/layout/screens'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { RowsSkeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'
import { occurredAtCairo } from '@/lib/time'

import type { Transfer } from './transferApi'
import { TransferActions } from './TransferActions'
import { useTransfer } from './transferHooks'
import { TransferLines } from './TransferLines'
import { TransferStatusBadge } from './TransferStatusBadge'

/** `/stock/transfers/:id`: one transfer, seen from either of its branches. */
export function TransferPage() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  const query = useTransfer(id)
  const transfer = query.data
  const missing = query.error instanceof ApiError && query.error.status === 404

  return (
    <div className="flex flex-col gap-5">
      <Button asChild variant="ghost" size="sm" className="self-start ps-2">
        <Link to={screens.transfers.path}>
          <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
          {t('nav.transfers')}
        </Link>
      </Button>
      {!transfer && query.isError && (
        <EmptyState
          tone={missing ? 'neutral' : 'danger'}
          icon={missing ? FileXIcon : CloudOffIcon}
          title={missing ? t('transfers.view.notFound') : errorMessage(query.error)}
        />
      )}
      {!transfer && !query.isError && <RowsSkeleton rows={4} rowClass="h-12 rounded-xl" />}
      {transfer && <TransferView transfer={transfer} />}
    </div>
  )
}

function TransferView({ transfer }: { transfer: Transfer }) {
  const { t, i18n } = useTranslation()
  const { me, can } = useAuth()
  const branchId = useActiveBranch()
  // Names and times isolated: a Latin name or a date beside Arabic must not reorder the sentence.
  const at = (iso: string) => `\u2068${occurredAtCairo(iso, i18n.language)}\u2069`
  const who = (person: { name: string } | null) => `\u2068${person?.name ?? ''}\u2069`
  // On the way, and this person could receive it, but from the destination, which is not the active branch.
  const elsewhere =
    transfer.status === 'sent' &&
    can('stock.transfer') &&
    transfer.to_branch.id !== branchId &&
    me.branches.some((branch) => branch.id === transfer.to_branch.id)
      ? transfer.to_branch.name
      : null

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span dir="ltr">{transfer.number}</span>
            <TransferStatusBadge status={transfer.status} />
          </span>
        }
        description={
          <span className="flex flex-col gap-1">
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <bdi className="font-medium text-foreground">{transfer.from_branch.name}</bdi>
              <ArrowLeftIcon aria-label={t('transfers.to')} className="size-4 ltr:rotate-180" />
              <bdi className="font-medium text-foreground">{transfer.to_branch.name}</bdi>
            </span>
            <span>{t('transfers.view.sentBy', { name: who(transfer.sent_by), at: at(transfer.sent_at) })}</span>
          </span>
        }
        actions={<TransferActions transfer={transfer} />}
      />
      {transfer.status === 'received' && transfer.received_at && (
        <p className="rounded-2xl border border-success/30 bg-success/8 px-4 py-3 text-sm">
          {t('transfers.view.receivedBy', { name: who(transfer.received_by), at: at(transfer.received_at) })}
        </p>
      )}
      {transfer.status === 'cancelled' && transfer.cancelled_at && (
        <p className="rounded-2xl border bg-muted/40 px-4 py-3 text-sm">
          {t('transfers.view.cancelledBy', { name: who(transfer.cancelled_by), at: at(transfer.cancelled_at) })}
        </p>
      )}
      {elsewhere && (
        <p className="rounded-2xl border border-warning/35 bg-warning/10 px-4 py-3 text-sm">
          {t('transfers.view.switchToReceive', { branch: elsewhere })}
        </p>
      )}
      {transfer.note && (
        <p className="rounded-2xl border bg-card px-4 py-3 text-sm">
          <bdi>{transfer.note}</bdi>
        </p>
      )}
      <TransferLines transfer={transfer} />
    </>
  )
}
