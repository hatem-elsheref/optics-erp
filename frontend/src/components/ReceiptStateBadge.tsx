import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { receiptState, type ReceiptRow } from '@/lib/suppliers'

const TONES = { unpaid: 'warning', partial: 'primary', paid: 'success', returned: 'neutral' } as const

/** A posted receipt's payment badge; a receipt whose goods all went back says "returned", not "paid". */
export function ReceiptStateBadge({ receipt }: { receipt: Pick<ReceiptRow, 'payment_status' | 'returned' | 'total'> }) {
  const { t } = useTranslation()
  const state = receiptState(receipt)
  if (state === null) return null
  return <Badge tone={TONES[state]}>{t(`receiptStates.${state}`)}</Badge>
}
