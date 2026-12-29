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

/** `/purchases/returns/new` (blank) or `?receipt=<id>` (from a posted receipt of the active branch). */
export function SupplierReturnFormPage() {
  const [params] = useSearchParams()
  const receiptId = params.get('receipt') ?? ''
  return receiptId === '' ? <ReturnForm receipt={null} /> : <FromReceipt key={receiptId} id={receiptId} />
}

function FromReceipt({ id }: { id: string }) {
  const { t } = useTranslation()
  const branchId = useActiveBranch()
  const query = useReceipt(id)
  const [first, setFirst] = useState<Receipt | null>(null)
  if (query.data && !first) setFirst(query.data)

  if (first && first.status === 'posted' && first.branch.id === branchId) return <ReturnForm receipt={first} />
  if (first) {
    return (
      <EmptyState
        icon={FileXIcon}
        title={t(first.status === 'posted' ? 'purchases.view.otherBranch' : 'purchases.returns.notPosted', {
          branch: first.branch.name,
        })}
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
