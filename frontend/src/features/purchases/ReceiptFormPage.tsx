import { CloudOffIcon, FileXIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { CardSkeleton, RowsSkeleton } from '@/components/ui/skeleton'
import { receiptPath } from '@/lib/suppliers'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { Receipt } from './api'
import { useReceipt } from './hooks'
import { ReceiptForm } from './ReceiptForm'

/** `/purchases/new`. The route asks for `purchases.manage`. */
export function NewReceiptPage() {
  return <ReceiptForm draft={null} />
}

/** `/purchases/:id/edit`: a draft of the active branch. The form starts from it as first read. */
export function EditReceiptPage() {
  const { id = '' } = useParams()
  return <Edit key={id} id={id} />
}

function Edit({ id }: { id: string }) {
  const { t } = useTranslation()
  const branchId = useActiveBranch()
  const query = useReceipt(id)
  const [first, setFirst] = useState<Receipt | null>(null)
  if (query.data && !first) setFirst(query.data)

  // Only a draft of this branch can be changed (the server finds no other).
  if (first && first.status === 'draft' && first.branch.id === branchId) return <ReceiptForm draft={first} />

  if (first) {
    return (
      <EmptyState
        icon={FileXIcon}
        title={t(first.status === 'draft' ? 'purchases.view.otherBranch' : 'purchases.form.notDraft', {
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

  const missing = query.error instanceof ApiError && query.error.status === 404
  if (query.isError) {
    return (
      <EmptyState
        tone={missing ? 'neutral' : 'danger'}
        icon={missing ? FileXIcon : CloudOffIcon}
        title={missing ? t('purchases.view.notFound') : errorMessage(query.error)}
      />
    )
  }
  return (
    <div className="flex flex-col gap-5">
      <CardSkeleton />
      <RowsSkeleton rows={3} rowClass="h-14 rounded-xl" />
    </div>
  )
}
