import { EyeIcon, LockIcon, PencilIcon, ShieldIcon, Trash2Icon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { Column } from '@/components/data/columns'
import { RowActions, type RowAction } from '@/components/data/RowActions'
import { Badge } from '@/components/ui/badge'
import { roleLabel } from '@/lib/roles'

import { useRoleAccess } from './access'
import type { Role } from './api'

type Handlers = {
  /** `opener` gets the focus back when the sheet closes. */
  onOpen: (role: Role, opener: HTMLElement) => void
  onDelete: (role: Role, opener: HTMLElement) => void
}

/** The roles table's columns; the ⋮ menu views or edits, and deletes where the backend allows it. */
export function useRoleColumns({ onOpen, onDelete }: Handlers): Column<Role>[] {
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

  return [
    {
      id: 'name',
      header: t('roles.name'),
      cell: (role) => (
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"
          >
            {role.is_system ? <LockIcon className="size-4" /> : <ShieldIcon className="size-4" />}
          </span>
          <span className="font-medium">{roleLabel(role, t)}</span>
          {role.is_system && <Badge tone="outline">{t('roles.system')}</Badge>}
        </div>
      ),
    },
    {
      id: 'permissions',
      header: t('roles.permissions'),
      hideBelow: 'sm',
      hideable: true,
      className: 'text-muted-foreground',
      cell: (role) =>
        role.permissions.includes('*')
          ? t('roles.allPermissions')
          : t('roles.permissionCount', { count: role.permissions.length }),
    },
    {
      id: 'users',
      header: t('roles.users'),
      numeric: true,
      hideable: true,
      className: 'font-medium',
      cell: (role) => role.users_count,
    },
    {
      id: 'actions',
      header: t('roles.actions'),
      srHeader: true,
      className: 'w-12 px-2 text-end',
      cell: (role) => <RowActions label={t('list.rowActions', { name: roleLabel(role, t) })} actions={actions(role)} />,
    },
  ]
}
