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

import type { Receipt } from './api'
import { useReceipt } from './hooks'
import { ReturnForm } from './ReturnForm'
import { returnableOf } from './returnSchema'

/** `/purchases/returns/new` (blank) or `?receipt=<id>` (from a posted receipt of the active branch). */
export function SupplierReturnFormPage() {
  const [params] = useSearchParams()
  const receiptId = params.get('receipt') ?? ''
  return receiptId === '' ? <ReturnForm receipt={null} /> : <FromReceipt key={receiptId} id={receiptId} />
}

function FromReceipt({ id }: { id: string }) {
  const { t } = useTranslation()
  const branchId = useActiveBranch()
  // Seeded once, from a read made after opening: a cached `returned_quantity` may be out of date.
  const query = useReceipt(id, { fresh: true })
  const [first, setFirst] = useState<Receipt | null>(null)
  if (query.data && query.isFetchedAfterMount && !query.isFetching && !query.isError && !first) setFirst(query.data)

  const reason =
    first === null
      ? null
      : first.status !== 'posted'
        ? t('purchases.returns.notPosted')
        : first.branch.id !== branchId
          ? t('purchases.view.otherBranch', { branch: first.branch.name })
          : returnableOf(first) === 0
            ? t('purchases.returns.nothingLeft')
            : null
  if (first && reason === null) return <ReturnForm receipt={first} />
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
