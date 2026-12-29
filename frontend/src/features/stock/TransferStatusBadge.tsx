import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'

import type { TransferStatus } from './transferApi'

const TONES = { sent: 'warning', received: 'success', cancelled: 'neutral' } as const

/** On the way (sent), received, or cancelled back to the source. */
export function TransferStatusBadge({ status }: { status: TransferStatus }) {
  const { t } = useTranslation()
  return (
    <Badge tone={TONES[status]} dot>
      {t(`transfers.statuses.${status}`)}
    </Badge>
  )
}
