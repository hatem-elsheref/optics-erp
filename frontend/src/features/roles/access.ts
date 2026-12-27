import { useAuth } from '@/lib/session'

import type { Role } from './api'

/** Why a role cannot be edited: it is the owner's, the person only reads roles, or it holds more than they do. */
export type Lock = 'system' | 'readOnly' | 'beyond' | null

/** The backend's rules (`RolePolicy`, `SaveRole`), so the screen offers only what will be accepted. */
export function useRoleAccess() {
  const { me, can } = useAuth()
  const canWrite = can('roles.manage') && can('branches.all')
  const holds = (permission: string) => me.permissions.includes(permission)

  /** No role: a new one. */
  const lockOf = (role?: Role): Lock => {
    if (role?.is_system) return 'system'
    if (!canWrite) return 'readOnly'
    return role?.permissions.every(holds) === false ? 'beyond' : null
  }

  return { canWrite, holds, lockOf }
}
