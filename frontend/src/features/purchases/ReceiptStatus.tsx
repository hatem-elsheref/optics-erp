import { useTranslation } from 'react-i18next'

import { ReceiptStateBadge } from '@/components/ReceiptStateBadge'
import { Badge } from '@/components/ui/badge'
import type { ReceiptRow } from '@/lib/suppliers'

/** A posted receipt says how far it is paid (or returned); a draft or a void receipt says that. */
export function ReceiptStatus({ receipt }: { receipt: ReceiptRow | Omit<ReceiptRow, 'lines_count'> }) {
  const { t } = useTranslation()
  if (receipt.status === 'posted') return <ReceiptStateBadge receipt={receipt} />
  return (
    <Badge tone={receipt.status === 'void' ? 'danger' : 'neutral'}>{t(`purchases.statuses.${receipt.status}`)}</Badge>
  )
}
