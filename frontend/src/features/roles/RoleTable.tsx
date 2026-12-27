import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

import { useRoleAccess } from './access'
import type { Role } from './api'

type Props = {
  roles: Role[]
  /** `opener` gets the focus back when the dialog closes. */
  onOpen: (role: Role, opener: HTMLElement) => void
  onDelete: (role: Role, opener: HTMLElement) => void
}

/** A row takes the focus, and Enter on it opens the role. */
export function RoleTable({ roles, onOpen, onDelete }: Props) {
  const { t } = useTranslation()
  const { canWrite, lockOf } = useRoleAccess()

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t('roles.name')}</TableHead>
          <TableHead>{t('roles.users')}</TableHead>
          <TableHead>{t('roles.actions')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {roles.map((role) => (
          <TableRow
            key={role.id}
            tabIndex={0}
            className="outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            onKeyDown={(event) => {
              // Enter on one of the row's buttons is that button's.
              if (event.key === 'Enter' && event.target === event.currentTarget) {
                event.preventDefault()
                onOpen(role, event.currentTarget)
              }
            }}
          >
            <TableCell>
              {role.name}
              {role.is_system && <span className="ms-2 text-xs text-muted-foreground">{t('roles.system')}</span>}
            </TableCell>
            <TableCell>{role.users_count}</TableCell>
            <TableCell>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={(event) => onOpen(role, event.currentTarget)}>
                  {t(lockOf(role) ? 'roles.view' : 'common.edit')}
                </Button>
                {/* Deleting is bounded as editing is (backend `DeleteRole`). */}
                {canWrite && !role.is_system && lockOf(role) !== 'beyond' && (
                  <Button variant="ghost" size="sm" onClick={(event) => onDelete(role, event.currentTarget)}>
                    {t('roles.delete')}
                  </Button>
                )}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
