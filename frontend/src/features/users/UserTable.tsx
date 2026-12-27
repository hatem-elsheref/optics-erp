import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAllRoles } from '@/lib/roles'

import { givesAllBranches, useUserAccess } from './access'
import type { User } from './api'
import { DeactivateDialog } from './DeactivateDialog'
import { useSetUserActive } from './hooks'
import { UserActions, type Action } from './UserActions'

type Props = {
  users: User[]
  onEdit: (user: User, opener: HTMLElement) => void
  onReset: (user: User, opener: HTMLElement) => void
}

/** A row takes the focus, and Enter on it edits. */
export function UserTable({ users, onEdit, onReset }: Props) {
  const { t } = useTranslation()
  const { isSelf, outOfReach } = useUserAccess()
  const roles = useAllRoles().data ?? []
  const toggle = useSetUserActive()
  const [closing, setClosing] = useState<{ user: User; opener: HTMLElement } | null>(null)

  const act = (action: Action, user: User, opener: HTMLElement) => {
    if (action === 'edit') onEdit(user, opener)
    else if (action === 'reset') onReset(user, opener)
    else if (toggle.isPending) return
    // Switching off is confirmed first.
    else if (user.is_active) setClosing({ user, opener })
    else toggle.mutate({ id: user.id, active: true })
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('users.name')}</TableHead>
            <TableHead>{t('users.phone')}</TableHead>
            <TableHead>{t('users.username')}</TableHead>
            <TableHead>{t('users.role')}</TableHead>
            <TableHead>{t('users.branches')}</TableHead>
            <TableHead>{t('users.status')}</TableHead>
            <TableHead>{t('users.actions')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => {
            const beyond = outOfReach(user, roles)
            const role = roles.find(({ id }) => id === user.role.id)
            const everywhere =
              user.branches.length === 0 &&
              role !== undefined &&
              givesAllBranches(role, user.permissions_grant, user.permissions_deny)
            return (
              <TableRow
                key={user.id}
                tabIndex={0}
                className="outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                onKeyDown={(event) => {
                  // Enter on one of the row's buttons is that button's.
                  if (!beyond && event.key === 'Enter' && event.target === event.currentTarget) {
                    event.preventDefault()
                    onEdit(user, event.currentTarget)
                  }
                }}
              >
                <TableCell>{user.name}</TableCell>
                <TableCell>
                  <span dir="ltr">{user.phone}</span>
                </TableCell>
                <TableCell>
                  <span dir="ltr">{user.username}</span>
                </TableCell>
                <TableCell>{user.role.name}</TableCell>
                <TableCell>
                  {everywhere ? (
                    t('users.everyBranch')
                  ) : (
                    <ul>
                      {user.branches.map((branch) => (
                        <li key={branch.id}>{branch.name}</li>
                      ))}
                    </ul>
                  )}
                </TableCell>
                <TableCell>{t(user.is_active ? 'users.active' : 'users.inactive')}</TableCell>
                <TableCell>
                  {beyond ? (
                    <span className="text-xs text-muted-foreground">{t('users.beyond')}</span>
                  ) : (
                    <UserActions user={user} self={isSelf(user)} busy={toggle.isPending} onAction={act} />
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {closing && (
        <DeactivateDialog
          user={closing.user}
          returnFocus={closing.opener}
          onClose={() => setClosing(null)}
          onConfirm={() => toggle.mutate({ id: closing.user.id, active: false })}
        />
      )}
    </>
  )
}
