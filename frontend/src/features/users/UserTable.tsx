import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { RowActions } from '@/components/data/RowActions'
import { SortableHead } from '@/components/data/SortableHead'
import { Avatar } from '@/components/layout/Avatar'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAllRoles } from '@/lib/roles'
import { nextSort } from '@/lib/useListParams'
import { cn } from '@/lib/utils'

import { givesAllBranches } from './access'
import { USER_SORT, type User } from './api'
import { BranchChips } from './BranchChips'
import { LastSeen } from './LastSeen'
import type { UserAction } from './useUserDialogs'
import { useUserRowActions } from './useUserRowActions'

type Props = {
  users: User[]
  sort: string
  onSort: (sort: string) => void
  stale?: boolean
  act: (action: UserAction, user: User, opener: HTMLElement) => void
  busy: boolean
}

/** A row takes the focus, and Enter on it edits; the name opens the person's page. */
export function UserTable({ users, sort, onSort, stale, act, busy }: Props) {
  const { t } = useTranslation()
  const roles = useAllRoles().data ?? []
  const { actionsFor, beyond, isSelf } = useUserRowActions(act, busy)
  const sortBy = (field: string) => onSort(nextSort(sort, field, USER_SORT))
  const head = (field: string, label: string, className?: string) => (
    <SortableHead field={field} sort={sort} fallback={USER_SORT} onSort={sortBy} className={className}>
      {label}
    </SortableHead>
  )

  return (
    <Table className={cn('transition-opacity', stale && 'opacity-60')}>
      <TableHeader>
        <TableRow>
          {head('name', t('users.name'))}
          <TableHead className="max-md:hidden">{t('users.phone')}</TableHead>
          <TableHead>{t('users.role')}</TableHead>
          <TableHead className="max-lg:hidden">{t('users.branches')}</TableHead>
          <TableHead>{t('users.status')}</TableHead>
          {head('last_login_at', t('users.lastLogin'), 'max-sm:hidden')}
          <TableHead className="w-12">
            <span className="sr-only">{t('users.actions')}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((user) => {
          const out = beyond(user)
          const role = roles.find(({ id }) => id === user.role.id)
          const everywhere =
            user.branches.length === 0 &&
            role !== undefined &&
            givesAllBranches(role, user.permissions_grant, user.permissions_deny)
          return (
            <TableRow
              key={user.id}
              tabIndex={0}
              onKeyDown={(event) => {
                if (!out && event.key === 'Enter' && event.target === event.currentTarget) {
                  event.preventDefault()
                  act('edit', user, event.currentTarget)
                }
              }}
            >
              <TableCell>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={user.name} tone={isSelf(user) ? 'primary' : 'neutral'} />
                  <div className="min-w-0 leading-tight">
                    <Link
                      to={`/users/${user.id}`}
                      className="block truncate font-semibold underline-offset-4 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {user.name}
                    </Link>
                    <span aria-hidden className="block truncate text-xs text-muted-foreground" dir="ltr">
                      {user.username ? `@${user.username}` : isSelf(user) ? t('users.you') : ''}
                    </span>
                  </div>
                </div>
              </TableCell>
              <TableCell className="text-muted-foreground tabular-nums max-md:hidden">
                <span dir="ltr">{user.phone}</span>
              </TableCell>
              <TableCell>
                <Badge tone="outline">{user.role.name}</Badge>
              </TableCell>
              <TableCell className="max-lg:hidden">
                {everywhere ? (
                  <span className="text-sm text-muted-foreground">{t('users.everyBranch')}</span>
                ) : (
                  <BranchChips branches={user.branches} />
                )}
              </TableCell>
              <TableCell>
                <Badge tone={user.is_active ? 'success' : 'neutral'} dot>
                  {t(user.is_active ? 'users.active' : 'users.inactive')}
                </Badge>
              </TableCell>
              <TableCell className="text-sm text-muted-foreground max-sm:hidden">
                <LastSeen at={user.last_login_at} />
              </TableCell>
              <TableCell className="px-2 text-end">
                {out ? (
                  <span className="text-xs whitespace-nowrap text-muted-foreground">{t('users.beyond')}</span>
                ) : (
                  <RowActions label={t('list.rowActions', { name: user.name })} actions={actionsFor(user)} />
                )}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
