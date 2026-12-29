import { ArrowRightIcon, CloudOffIcon, TruckIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { screens } from '@/components/layout/screens'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { CardSkeleton, RowsSkeleton } from '@/components/ui/skeleton'
import { useActiveBranch } from '@/lib/useActiveBranch'

import { archiveBody } from './format'
import { useSetSupplierArchived, useSupplier } from './hooks'
import { OpeningBalanceDialog } from './OpeningBalanceDialog'
import { PaymentDialog } from './PaymentDialog'
import { SupplierForm } from './SupplierForm'
import { SupplierHeader, type SupplierAction } from './SupplierHeader'
import { SupplierTabs, type Tab } from './SupplierTabs'

function Back() {
  const { t } = useTranslation()
  return (
    <Button asChild variant="ghost" size="sm" className="self-start ps-2" data-print="hide">
      <Link to={screens.suppliers.path}>
        <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
        {t('suppliers.page.back')}
      </Link>
    </Button>
  )
}

type Open = { action: Exclude<SupplierAction, 'restore'>; opener: HTMLElement }

/** A supplier's account: balance and open receipts, statement, purchases, payments, returns, last prices. */
export function SupplierPage() {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const branchId = useActiveBranch()
  const query = useSupplier(id)
  const archive = useSetSupplierArchived()
  const [open, setOpen] = useState<Open | null>(null)
  const [params, setParams] = useSearchParams()
  const supplier = query.data

  if (!supplier) {
    const missing = query.error instanceof ApiError && query.error.status === 404
    return (
      <div className="flex flex-col gap-5">
        <Back />
        {query.isError ? (
          <EmptyState
            tone={missing ? 'neutral' : 'danger'}
            icon={missing ? TruckIcon : CloudOffIcon}
            title={missing ? t('suppliers.page.notFound') : errorMessage(query.error)}
            description={missing ? t('suppliers.page.notFoundHint') : t('list.failedHint')}
            action={
              !missing && (
                <Button variant="outline" onClick={() => void query.refetch()}>
                  {t('common.retry')}
                </Button>
              )
            }
          />
        ) : (
          <>
            <RowsSkeleton rows={1} rowClass="h-28 rounded-2xl" />
            <CardSkeleton count={2} className="xl:grid-cols-2" />
          </>
        )}
      </div>
    )
  }

  const act = (action: SupplierAction, opener: HTMLElement) => {
    if (action !== 'restore') return setOpen({ action, opener })
    if (!archive.isPending && branchId !== null) {
      archive.mutate({ id: supplier.id, name: supplier.name, archived: false, branchId })
    }
  }
  const showTab = (tab: Tab) =>
    setParams(
      (current) => {
        const out = new URLSearchParams()
        // The dates of the statement and the purchases are shared; a page number belongs to one tab's list.
        for (const name of ['from', 'to']) if (current.get(name)) out.set(name, current.get(name)!)
        if (tab !== 'overview') out.set('tab', tab)
        return out
      },
      { replace: true },
    )
  const close = () => setOpen(null)

  return (
    <div className="flex flex-col gap-5">
      <Back />
      <SupplierHeader supplier={supplier} act={act} busy={archive.isPending} />
      {supplier.archived_at && (
        <p data-print="hide" className="rounded-xl border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
          {t('suppliers.page.archivedNote')}
        </p>
      )}
      <SupplierTabs supplier={supplier} asked={params.get('tab')} onTab={showTab} act={act} />

      {open?.action === 'edit' && <SupplierForm supplier={supplier} returnFocus={open.opener} onClose={close} />}
      {open?.action === 'opening' && (
        <OpeningBalanceDialog supplier={supplier} returnFocus={open.opener} onClose={close} />
      )}
      {open?.action === 'pay' && <PaymentDialog supplier={supplier} returnFocus={open.opener} onClose={close} />}
      {open?.action === 'archive' && (
        <ConfirmDialog
          title={t('suppliers.archiveTitle', { name: supplier.name })}
          body={archiveBody(t, supplier)}
          action={t('suppliers.archive')}
          returnFocus={open.opener}
          onClose={close}
          onConfirm={() =>
            branchId !== null && archive.mutate({ id: supplier.id, name: supplier.name, archived: true, branchId })
          }
        />
      )}
    </div>
  )
}
