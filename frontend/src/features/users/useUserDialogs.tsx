import { useState } from 'react'

import { useAllRoles } from '@/lib/roles'

import { useUserAccess } from './access'
import type { User } from './api'
import { DeactivateDialog } from './DeactivateDialog'
import { useSetUserActive } from './hooks'
import { ResetPasswordDialog } from './ResetPasswordDialog'
import { UserForm } from './UserForm'

export type UserAction = 'add' | 'edit' | 'reset' | 'toggle'

type Open = { kind: 'add' | 'edit' | 'reset' | 'deactivate'; user?: User; opener: HTMLElement }

/**
 * What the staff screens open: the add/edit sheet, the password dialog, and the deactivate confirmation, each
 * giving the focus back to what opened it. Activating needs no confirmation and goes at once.
 */
export function useUserDialogs() {
  const [open, setOpen] = useState<Open | null>(null)
  const toggle = useSetUserActive()
  const { outOfReach } = useUserAccess()
  const roles = useAllRoles().data ?? []
  /** Someone this person may not touch (backend rules): no edit, no actions. */
  const beyond = (user: User) => outOfReach(user, roles)

  const act = (action: UserAction, user: User | undefined, opener: HTMLElement) => {
    if (action !== 'toggle') return setOpen({ kind: action, user, opener })
    if (!user || toggle.isPending) return
    // Switching off is confirmed first.
    if (user.is_active) setOpen({ kind: 'deactivate', user, opener })
    else toggle.mutate({ id: user.id, active: true, name: user.name })
  }

  const close = () => setOpen(null)
  let dialogs = null
  if (open?.kind === 'add' || open?.kind === 'edit') {
    dialogs = <UserForm user={open.user} returnFocus={open.opener} onClose={close} />
  } else if (open?.kind === 'reset' && open.user) {
    dialogs = <ResetPasswordDialog user={open.user} returnFocus={open.opener} onClose={close} />
  } else if (open?.kind === 'deactivate' && open.user) {
    const user = open.user
    dialogs = (
      <DeactivateDialog
        user={user}
        returnFocus={open.opener}
        onClose={close}
        onConfirm={() => toggle.mutate({ id: user.id, active: false, name: user.name })}
      />
    )
  }

  return { act, busy: toggle.isPending, dialogs, beyond }
}
