import { useParams } from 'react-router'

import { AdjustmentForm } from './AdjustmentForm'
import { AdjustmentView } from './AdjustmentView'

/** `/stock/adjustments/new` (`stock.adjust`). */
export function NewAdjustmentPage() {
  return <AdjustmentForm />
}

/** `/stock/adjustments/:id` (`products.view`). */
export function AdjustmentPage() {
  const { id = '' } = useParams()
  return <AdjustmentView id={id} />
}
