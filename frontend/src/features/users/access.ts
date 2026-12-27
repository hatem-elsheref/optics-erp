import type { Role } from '@/lib/roles'
import { useAuth } from '@/lib/session'

import type { User } from './api'

/** The slug of the system role, which `me` and a user row carry instead of `is_system`. */
export const OWNER = 'owner'

/** Whether this role and these overrides add up to `branches.all` (backend `Permissions::effective`). */
export const givesAllBranches = (role: Role, grant: string[], deny: string[]) =>
  !deny.includes('branches.all') && [...role.permissions, ...grant].some((p) => p === '*' || p === 'branches.all')

/** The backend's rules (`GuardDelegation`), so the screen offers only what will be accepted. */
export function useUserAccess() {
  const { me, can } = useAuth()
  const isOwner = me.role.slug === OWNER

  const isSelf = (user: User) => user.id === me.id

  /** The owner role passes only from owner to owner; any other, when the actor holds all it holds. */
  const assignable = (role: Role) => (role.is_system ? isOwner : role.permissions.every(can))

  /** Someone who holds more than the actor: every write to them would be refused. */
  const outOfReach = (user: User, roles: Role[]) => {
    if (isOwner) return false
    if (user.role.slug === OWNER) return true
    const fromRole = roles.find((role) => role.id === user.role.id)?.permissions ?? []
    return [...fromRole, ...user.permissions_grant].some((p) => !can(p) && !user.permissions_deny.includes(p))
  }

  return { isSelf, assignable, outOfReach }
}
