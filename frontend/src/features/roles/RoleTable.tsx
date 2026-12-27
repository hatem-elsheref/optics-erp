import { EyeIcon, LockIcon, PencilIcon, ShieldIcon, Trash2Icon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { RowActions, type RowAction } from '@/components/data/RowActions'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'

import { useRoleAccess } from './access'
import type { Role } from './api'

type Props = {
  roles: Role[]
  stale?: boolean
  /** `opener` gets the focus back when the sheet closes. */
  onOpen: (role: Role, opener: HTMLElement) => void
  onDelete: (role: Role, opener: HTMLElement) => void
}

/** A row takes the focus, and Enter on it opens the role. */
export function RoleTable({ roles, stale, onOpen, onDelete }: Props) {
  const { t } = useTranslation()
  const { canWrite, lockOf } = useRoleAccess()

  const actions = (role: Role): RowAction[] => {
    const locked = lockOf(role) !== null
    const list: RowAction[] = [
      {
        label: t(locked ? 'roles.view' : 'common.edit'),
        icon: locked ? EyeIcon : PencilIcon,
        onSelect: (opener) => onOpen(role, opener),
      },
    ]
    // Deleting is bounded as editing is (backend `DeleteRole`).
    if (canWrite && !role.is_system && lockOf(role) !== 'beyond') {
      list.push({
        label: t('roles.delete'),
        icon: Trash2Icon,
        destructive: true,
        separated: true,
        onSelect: (opener) => onDelete(role, opener),
      })
    }
    return list
  }

  return (
    <Table className={cn('transition-opacity', stale && 'opacity-60')}>
      <TableHeader>
        <TableRow>
          <TableHead>{t('roles.name')}</TableHead>
          <TableHead className="max-sm:hidden">{t('roles.permissions')}</TableHead>
          <TableHead numeric>{t('roles.users')}</TableHead>
          <TableHead className="w-12">
            <span className="sr-only">{t('roles.actions')}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {roles.map((role) => (
          <TableRow
            key={role.id}
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && event.target === event.currentTarget) {
                event.preventDefault()
                onOpen(role, event.currentTarget)
              }
            }}
          >
            <TableCell>
              <div className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"
                >
                  {role.is_system ? <LockIcon className="size-4" /> : <ShieldIcon className="size-4" />}
                </span>
                <span className="font-semibold">{role.name}</span>
                {role.is_system && <Badge tone="outline">{t('roles.system')}</Badge>}
              </div>
            </TableCell>
            <TableCell className="text-muted-foreground max-sm:hidden">
              {role.permissions.includes('*')
                ? t('roles.allPermissions')
                : t('roles.permissionCount', { count: role.permissions.length })}
            </TableCell>
            <TableCell numeric className="font-semibold">
              {role.users_count}
            </TableCell>
            <TableCell className="px-2 text-end">
              <RowActions label={t('list.rowActions', { name: role.name })} actions={actions(role)} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
