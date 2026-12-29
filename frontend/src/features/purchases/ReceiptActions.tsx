import { BanknoteIcon, PencilIcon, PrinterIcon, SendIcon, Trash2Icon, Undo2Icon, XCircleIcon } from 'lucide-react'
import { useState, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'

import { errorMessage } from '@/api/errors'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { screens } from '@/components/layout/screens'
import { Button } from '@/components/ui/button'
import { labelsPath } from '@/lib/labels'
import { compareMoney } from '@/lib/money'
import { useAuth } from '@/lib/session'
import { supplierPath } from '@/lib/suppliers'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { Receipt } from './api'
import { useDeleteReceipt, usePostReceipt, useVoidReceipt } from './hooks'
import { lineProblems } from './lineProblems'
import { returnableOf } from './returnSchema'
import { VoidReceiptDialog } from './VoidReceiptDialog'

type Props = { receipt: Receipt; onProblems: (lines: Map<number, string>) => void }
type Open = { kind: 'post' | 'delete' | 'void'; opener: HTMLElement }

/** The labels page for the receipt's items, a label per unit received (a variant on two lines once, summed). */
function labelsOf(receipt: Receipt) {
  const units = new Map<string, number>()
  for (const line of receipt.lines) units.set(line.variant.id, (units.get(line.variant.id) ?? 0) + line.quantity)
  return labelsPath({ ids: [...units.keys()], qty: [...units.values()] })
}

/**
 * What can be done with the receipt, by state and right. Writes only reach a receipt of the active branch (the server
 * finds no other); reads, labels and paying work from any.
 */
export function ReceiptActions({ receipt, onProblems }: Props) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const navigate = useNavigate()
  const branchId = useActiveBranch()
  const [open, setOpen] = useState<Open | null>(null)
  const post = usePostReceipt()
  const voiding = useVoidReceipt()
  const remove = useDeleteReceipt()
  const writes = can('purchases.manage') && can('suppliers.view') && receipt.branch.id === branchId
  const number = receipt.number ?? ''

  const refused = (error: unknown) => {
    const { lines, rest } = lineProblems(error)
    onProblems(lines)
    // Nothing named a line: the toast says it (`not_draft`, `receipt_has_returns`, 409 `try_again`, offline).
    if (lines.size === 0) toast.error(errorMessage(error))
    else toast.error([t('purchases.view.lineProblems'), ...rest].join(' '))
  }
  const act = (kind: Open['kind']) => (event: MouseEvent<HTMLElement>) => setOpen({ kind, opener: event.currentTarget })

  return (
    <>
      {receipt.status === 'draft' && writes && (
        <>
          <Button variant="destructive-ghost" onClick={act('delete')}>
            <Trash2Icon aria-hidden />
            {t('purchases.view.delete')}
          </Button>
          <Button asChild variant="outline">
            <Link to={`${screens.purchases.path}/${receipt.id}/edit`}>
              <PencilIcon aria-hidden />
              {t('purchases.view.edit')}
            </Link>
          </Button>
          <Button onClick={act('post')} loading={post.isPending} aria-disabled={post.isPending || undefined}>
            <SendIcon aria-hidden />
            {t('purchases.view.post')}
          </Button>
        </>
      )}
      {receipt.status === 'posted' && (
        <>
          {/* A receipt with returns is not voided (`receipt_has_returns`): the rest is returned instead. */}
          {writes && compareMoney(receipt.returned, '0') !== 1 && (
            <Button variant="destructive-ghost" onClick={act('void')}>
              <XCircleIcon aria-hidden />
              {t('purchases.view.void')}
            </Button>
          )}
          <Button variant="outline" onClick={() => void navigate(labelsOf(receipt))}>
            <PrinterIcon aria-hidden />
            {t('purchases.view.labels')}
          </Button>
          {/* Nothing left on any line once everything went back. */}
          {writes && returnableOf(receipt) > 0 && (
            <Button asChild variant="outline">
              <Link to={`${screens.purchases.path}/returns/new?receipt=${receipt.id}`}>
                <Undo2Icon aria-hidden />
                {t('purchases.view.return')}
              </Link>
            </Button>
          )}
          {can('supplier_payments.create') && compareMoney(receipt.left, '0') === 1 && (
            <Button asChild>
              <Link to={supplierPath(receipt.supplier)}>
                <BanknoteIcon aria-hidden />
                {t('purchases.view.pay')}
              </Link>
            </Button>
          )}
        </>
      )}

      {open?.kind === 'post' && (
        <ConfirmDialog
          title={t('purchases.view.postTitle')}
          body={t('purchases.view.postBody')}
          action={t('purchases.view.post')}
          destructive={false}
          returnFocus={open.opener}
          onClose={() => setOpen(null)}
          onConfirm={() => {
            if (post.isPending || branchId === null) return
            onProblems(new Map())
            post.mutate(
              { id: receipt.id, branchId },
              {
                onSuccess: ({ data }) =>
                  toast.success(t('purchases.form.posted', { number: `\u2066${data.number ?? ''}\u2069` })),
                onError: refused,
              },
            )
          }}
        />
      )}
      {open?.kind === 'delete' && (
        <ConfirmDialog
          title={t('purchases.view.deleteTitle')}
          body={t('purchases.view.deleteBody')}
          action={t('purchases.view.delete')}
          returnFocus={open.opener}
          onClose={() => setOpen(null)}
          onConfirm={() =>
            branchId !== null &&
            remove.mutate(
              { id: receipt.id, branchId },
              { onSuccess: () => void navigate(screens.purchases.path, { replace: true }) },
            )
          }
        />
      )}
      {open?.kind === 'void' && (
        <VoidReceiptDialog
          number={number}
          busy={voiding.isPending && !voiding.isPaused}
          returnFocus={open.opener}
          onClose={() => setOpen(null)}
          onVoid={(reason) => {
            if (voiding.isPending || branchId === null) return
            onProblems(new Map())
            voiding.mutate({ id: receipt.id, reason, branchId }, { onError: refused, onSettled: () => setOpen(null) })
          }}
        />
      )}
    </>
  )
}
