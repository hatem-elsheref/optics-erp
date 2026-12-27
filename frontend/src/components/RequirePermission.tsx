import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'

import { canAny, useAuth } from '@/lib/session'

type Props = {
  /** A list means any one of them. */
  permission: string | readonly string[]
  children?: ReactNode
}

/** As a layout route (no children) or around a part of a screen. The server checks every request anyway. */
export function RequirePermission({ permission, children }: Props) {
  const { t } = useTranslation()
  const { can } = useAuth()

  if (!canAny(can, permission)) return <p role="alert">{t('errors.forbidden')}</p>

  return children ?? <Outlet />
}
