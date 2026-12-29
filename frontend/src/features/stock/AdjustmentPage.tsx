import { useParams } from 'react-router'

import { useOpenedBranch } from '@/lib/useOpenedBranch'

import { AdjustmentForm } from './AdjustmentForm'
import { AdjustmentView } from './AdjustmentView'

/** `/stock/adjustments/new` (`stock.adjust`): recorded in the branch it was opened in; Start over takes the live one. */
export function NewAdjustmentPage() {
  const { opened, restart } = useOpenedBranch()
  if (opened === null) return null
  return <AdjustmentForm key={opened} branchId={opened} onRestart={restart} />
}

/** `/stock/adjustments/:id` (`products.view`). */
export function AdjustmentPage() {
  const { id = '' } = useParams()
  return <AdjustmentView id={id} />
}
