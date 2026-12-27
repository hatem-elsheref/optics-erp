import type { ReactNode } from 'react'
import { Outlet } from 'react-router'

import { ForbiddenPage } from '@/components/ErrorPages'
import { canAny, useAuth } from '@/lib/session'

type Props = {
  /** A list means any one of them. */
  permission: string | readonly string[]
  children?: ReactNode
}

/** As a layout route (no children) or around a part of a screen. The server checks every request anyway. */
export function RequirePermission({ permission, children }: Props) {
  const { can } = useAuth()

  if (!canAny(can, permission)) return children === undefined ? <ForbiddenPage /> : null

  return children ?? <Outlet />
}
