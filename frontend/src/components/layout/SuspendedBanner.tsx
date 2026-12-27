import { TriangleAlertIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/lib/session'

export function SuspendedBanner() {
  const { t } = useTranslation()
  const { suspended } = useAuth()

  if (!suspended) return null

  return (
    <output className="flex items-center justify-center gap-2 border-b border-warning/25 bg-warning/10 px-4 py-2 text-center text-sm font-semibold text-warning">
      <TriangleAlertIcon aria-hidden className="size-4 shrink-0" />
      {t('errors.tenant_suspended')}
    </output>
  )
}
