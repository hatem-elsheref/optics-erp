import { useState } from 'react'

import type { PasswordRequest, User } from './api'
import { DismissRequestDialog } from './DismissRequestDialog'
import { useDismissPasswordRequest } from './hooks'
import { ResetPasswordDialog } from './ResetPasswordDialog'

type Open =
  | { kind: 'set'; user: Pick<User, 'id' | 'name'>; opener: HTMLElement }
  | { kind: 'dismiss'; request: Pick<PasswordRequest, 'id'> & { name: string }; opener: HTMLElement }

/** What a password request opens: the temporary-password dialog, or the dismiss confirmation. */
export function useRequestDialogs() {
  const [open, setOpen] = useState<Open | null>(null)
  const dismiss = useDismissPasswordRequest()
  const close = () => setOpen(null)

  let dialogs = null
  if (open?.kind === 'set') {
    dialogs = <ResetPasswordDialog user={open.user} returnFocus={open.opener} onClose={close} />
  } else if (open?.kind === 'dismiss') {
    const { request } = open
    dialogs = (
      <DismissRequestDialog
        name={request.name}
        returnFocus={open.opener}
        onClose={close}
        onConfirm={() => dismiss.mutate(request.id)}
      />
    )
  }

  return {
    setTemporary: (user: Pick<User, 'id' | 'name'>, opener: HTMLElement) => setOpen({ kind: 'set', user, opener }),
    askDismiss: (request: PasswordRequest | (Pick<PasswordRequest, 'id'> & { name: string }), opener: HTMLElement) =>
      setOpen({
        kind: 'dismiss',
        request: { id: request.id, name: 'user' in request ? request.user.name : request.name },
        opener,
      }),
    dismissing: dismiss.isPending,
    dialogs,
  }
}
