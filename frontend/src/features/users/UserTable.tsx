import { KeyRoundIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { Column } from '@/components/data/columns'
import { RowActions } from '@/components/data/RowActions'
import { Avatar } from '@/components/layout/Avatar'
import { Badge } from '@/components/ui/badge'
import { useAllRoles, roleLabel } from '@/lib/roles'

import { givesAllBranches } from './access'
import type { User } from './api'
import { BranchChips } from './BranchChips'
import { LastSeen } from './LastSeen'
import type { UserAction } from './useUserDialogs'
import { useUserRowActions } from './useUserRowActions'

/** The staff table's columns: the name opens the person's page; the ⋮ menu holds what may be done to them. */
export function useUserColumns(
  act: (action: UserAction, user: User, opener: HTMLElement) => void,
  busy: boolean,
): Column<User>[] {
  const { t } = useTranslation()
  const roles = useAllRoles().data
  const { actionsFor, beyond, isSelf } = useUserRowActions(act, busy)

  return [
    {
      id: 'name',
      header: t('users.name'),
      sort: 'name',
      card: 'title',
      cell: (user) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={user.name} tone={isSelf(user) ? 'primary' : 'neutral'} />
          <div className="min-w-0 leading-tight">
            <Link
              to={`/users/${user.id}`}
              className="block truncate font-medium underline-offset-4 hover:text-primary hover:underline"
            >
              {user.name}
            </Link>
            <span aria-hidden className="block truncate text-xs text-muted-foreground" dir="ltr">
              {user.username ? `@${user.username}` : isSelf(user) ? t('users.you') : ''}
            </span>
          </div>
          {user.pending_password_request && (
            <Badge tone="warning" className="h-5 px-2 text-[11px]">
              <KeyRoundIcon aria-hidden />
              <span className="max-sm:sr-only">{t('users.pendingBadge')}</span>
            </Badge>
          )}
        </div>
      ),
    },
    {
      id: 'phone',
      header: t('users.phone'),
      hideBelow: 'md',
      hideable: true,
      className: 'text-muted-foreground tabular-nums',
      cell: (user) => (user.phone ? <span dir="ltr">{user.phone}</span> : '—'),
    },
    {
      id: 'role',
      header: t('users.role'),
      hideable: true,
      cell: (user) => <Badge tone="outline">{roleLabel(user.role, t)}</Badge>,
    },
    {
      id: 'branches',
      header: t('users.branches'),
      hideBelow: 'lg',
      hideable: true,
      cell: (user) => {
        const role = roles?.find(({ id }) => id === user.role.id)
        const everywhere =
          user.branches.length === 0 &&
          role !== undefined &&
          givesAllBranches(role, user.permissions_grant, user.permissions_deny)
        return everywhere ? (
          <span className="text-sm text-muted-foreground">{t('users.everyBranch')}</span>
        ) : (
          <BranchChips branches={user.branches} />
        )
      },
    },
    {
      id: 'status',
      header: t('users.status'),
      hideable: true,
      cell: (user) => (
        <Badge tone={user.is_active ? 'success' : 'neutral'} dot>
          {t(user.is_active ? 'users.active' : 'users.inactive')}
        </Badge>
      ),
    },
    {
      id: 'last_login_at',
      header: t('users.lastLogin'),
      sort: 'last_login_at',
      hideBelow: 'sm',
      hideable: true,
      className: 'text-sm text-muted-foreground',
      cell: (user) => <LastSeen at={user.last_login_at} />,
    },
    {
      id: 'actions',
      header: t('users.actions'),
      srHeader: true,
      card: 'end',
      className: 'w-12 px-2 text-end',
      cell: (user) =>
        beyond(user) ? (
          <span className="text-xs whitespace-nowrap text-muted-foreground">{t('users.beyond')}</span>
        ) : (
          <RowActions label={t('list.rowActions', { name: user.name })} actions={actionsFor(user)} />
        ),
    },
  ]
}
