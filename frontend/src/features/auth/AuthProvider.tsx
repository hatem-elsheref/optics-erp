import { useMemo, type ReactNode } from 'react'

import { branchStore } from '@/lib/branchStore'
import { AuthContext, type Auth, type Me } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'

/** True once the shop can no longer write (the same rule as the backend's `TenantProfile::usable`). */
function isReadOnly({ status, trial_ends_at }: Me['tenant']): boolean {
  if (status === 'suspended') return true
  return status === 'trial' && trial_ends_at !== null && Date.parse(trial_ends_at) <= Date.now()
}

/** `writeRefused`: the server has answered 402 since the app opened. */
export function AuthProvider({ me, writeRefused, children }: { me: Me; writeRefused: boolean; children: ReactNode }) {
  const branchId = useActiveBranch()

  const auth = useMemo<Auth>(
    () => ({
      me,
      can: (permission) => me.permissions.includes(permission),
      activeBranch: me.branches.find((branch) => branch.id === branchId) ?? null,
      // Branch-scoped keys carry the branch, so nothing has to be reset.
      switchBranch: (id) => branchStore.set(id),
      suspended: writeRefused || isReadOnly(me.tenant),
    }),
    [me, branchId, writeRefused],
  )

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>
}
