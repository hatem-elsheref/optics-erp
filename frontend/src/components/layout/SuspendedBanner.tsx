import { useTranslation } from 'react-i18next'

import { useAuth } from '@/lib/session'

export function SuspendedBanner() {
  const { t } = useTranslation()
  const { suspended } = useAuth()

  if (!suspended) return null

  return (
    <output className="block bg-destructive px-4 py-2 text-center text-sm font-semibold text-destructive-foreground">
      {t('errors.tenant_suspended')}
    </output>
  )
}
