import { PackageCheckIcon, XCircleIcon } from 'lucide-react'
import { useState, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { errorMessage } from '@/api/errors'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { Transfer } from './transferApi'
import { useTransferStep } from './transferHooks'

type Step = 'receive' | 'cancel'
type Open = { step: Step; opener: HTMLElement }

/**
 * While the goods are on the way: the destination receives them, the source cancels (they come back). Each asks first;
 * one press sends one request, and a refusal (`not_in_transit`: done already from elsewhere) says so and re-reads.
 */
export function TransferActions({ transfer }: { transfer: Transfer }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const branchId = useActiveBranch()
  const [open, setOpen] = useState<Open | null>(null)
  const step = useTransferStep(transfer)
  if (transfer.status !== 'sent' || !can('stock.transfer') || branchId === null) return null

  const side: Step | null =
    transfer.to_branch.id === branchId ? 'receive' : transfer.from_branch.id === branchId ? 'cancel' : null
  if (side === null) return null
  const busy = step.isPending
  const number = `\u2066${transfer.number}\u2069`

  // One press, one request: confirming closes the dialog in the same press, and the button that opens it again is busy
  // until the answer (no in-flight ref needed; the test presses twice in one tick).
  const run = (chosen: Step) =>
    step.mutate(
      { step: chosen, branchId },
      {
        onSuccess: () => toast.success(t(`transfers.view.${chosen}Done`, { number })),
        onError: (error) => toast.error(errorMessage(error)),
      },
    )
  const ask = (event: MouseEvent<HTMLElement>) => {
    if (!busy) setOpen({ step: side, opener: event.currentTarget })
  }

  return (
    <>
      {side === 'receive' ? (
        <Button onClick={ask} loading={busy} aria-disabled={busy || undefined}>
          <PackageCheckIcon aria-hidden />
          {t('transfers.view.receive')}
        </Button>
      ) : (
        <Button variant="destructive-ghost" onClick={ask} loading={busy} aria-disabled={busy || undefined}>
          <XCircleIcon aria-hidden />
          {t('transfers.view.cancel')}
        </Button>
      )}
      {open && (
        <ConfirmDialog
          title={t(`transfers.view.${open.step}Title`, { number })}
          body={t(`transfers.view.${open.step}Body`, {
            branch: open.step === 'receive' ? transfer.from_branch.name : transfer.to_branch.name,
          })}
          action={t(`transfers.view.${open.step}`)}
          destructive={open.step === 'cancel'}
          returnFocus={open.opener}
          onClose={() => setOpen(null)}
          onConfirm={() => run(open.step)}
        />
      )}
    </>
  )
}
