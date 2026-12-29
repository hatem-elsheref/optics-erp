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
import { useOpenedBranch } from '@/lib/useOpenedBranch'

import type { Receipt } from './api'
import { useReceipt } from './hooks'
import { ReceiptForm } from './ReceiptForm'

/** `/purchases/new`. The route asks for `purchases.manage`. Saved in the branch it was opened in. */
export function NewReceiptPage() {
  const { opened, restart } = useOpenedBranch()
  if (opened === null) return null
  return <ReceiptForm key={opened} draft={null} branchId={opened} onRestart={restart} />
}

/**
 * `/purchases/:id/edit`: a draft of the branch active when it opened. The form starts from it as first read and keeps
 * that branch after a switch (the server finds the draft only there).
 */
export function EditReceiptPage() {
  const { id = '' } = useParams()
  return <Edit key={id} id={id} />
}

function Edit({ id }: { id: string }) {
  const { t } = useTranslation()
  const branchId = useActiveBranch()
  const query = useReceipt(id)
  // Read once, with whether it was this branch's draft then: a later switch neither unmounts nor discards the form.
  const [first, setFirst] = useState<{ receipt: Receipt; editable: boolean } | null>(null)
  if (query.data && !first) {
    setFirst({ receipt: query.data, editable: query.data.status === 'draft' && query.data.branch.id === branchId })
  }

  if (first?.editable) return <ReceiptForm draft={first.receipt} branchId={first.receipt.branch.id} />

  if (first) {
    return (
      <EmptyState
        icon={FileXIcon}
        title={t(first.receipt.status === 'draft' ? 'purchases.view.otherBranch' : 'purchases.form.notDraft', {
          branch: first.receipt.branch.name,
        })}
        action={
          <Button asChild variant="outline">
            <Link to={receiptPath(first.receipt)}>{t('purchases.form.openReceipt')}</Link>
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
