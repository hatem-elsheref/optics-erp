import { CloudOffIcon, FileXIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { RowsSkeleton } from '@/components/ui/skeleton'
import { receiptPath } from '@/lib/suppliers'
import { useActiveBranch } from '@/lib/useActiveBranch'
import { useOpenedBranch } from '@/lib/useOpenedBranch'

import type { Receipt } from './api'
import { useReceipt } from './hooks'
import { ReturnForm } from './ReturnForm'
import { returnableOf } from './returnSchema'

/**
 * `/purchases/returns/new` (blank, recorded in the branch it was opened in) or `?receipt=<id>` (from a posted receipt
 * of the branch active when it opened, recorded in the receipt's branch).
 */
export function SupplierReturnFormPage() {
  const [params] = useSearchParams()
  const receiptId = params.get('receipt') ?? ''
  return receiptId === '' ? <Blank /> : <FromReceipt key={receiptId} id={receiptId} />
}

function Blank() {
  const { opened, restart } = useOpenedBranch()
  if (opened === null) return null
  return <ReturnForm key={opened} receipt={null} branchId={opened} onRestart={restart} />
}

function FromReceipt({ id }: { id: string }) {
  const { t } = useTranslation()
  const branchId = useActiveBranch()
  // Seeded once, from a read made after opening: a cached `returned_quantity` may be out of date.
  const query = useReceipt(id, { fresh: true })
  // With whether it was this branch's then: checked once, so a later switch neither unmounts nor discards the form.
  const [seed, setSeed] = useState<{ receipt: Receipt; here: boolean } | null>(null)
  if (query.data && query.isFetchedAfterMount && !query.isFetching && !query.isError && !seed) {
    setSeed({ receipt: query.data, here: query.data.branch.id === branchId })
  }
  const first = seed?.receipt ?? null

  const reason =
    first === null
      ? null
      : first.status !== 'posted'
        ? t('purchases.returns.notPosted')
        : !seed?.here
          ? t('purchases.view.otherBranch', { branch: first.branch.name })
          : returnableOf(first) === 0
            ? t('purchases.returns.nothingLeft')
            : null
  if (first && reason === null) return <ReturnForm receipt={first} branchId={first.branch.id} />
  if (first) {
    return (
      <EmptyState
        icon={FileXIcon}
        title={reason}
        action={
          <Button asChild variant="outline">
            <Link to={receiptPath(first)}>{t('purchases.form.openReceipt')}</Link>
          </Button>
        }
      />
    )
  }
  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.status === 404
    return (
      <EmptyState
        tone={missing ? 'neutral' : 'danger'}
        icon={missing ? FileXIcon : CloudOffIcon}
        title={missing ? t('purchases.view.notFound') : errorMessage(query.error)}
      />
    )
  }
  return <RowsSkeleton rows={4} rowClass="h-14 rounded-xl" />
}
