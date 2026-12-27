import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'

import { useAuth } from '@/lib/session'

/** As a layout route (no children) or around a part of a screen. The server checks every request anyway. */
export function RequirePermission({ permission, children }: { permission: string; children?: ReactNode }) {
  const { t } = useTranslation()
  const { can } = useAuth()

  if (!can(permission)) return <p role="alert">{t('errors.forbidden')}</p>

  return children ?? <Outlet />
}
