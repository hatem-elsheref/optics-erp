import { KeyRoundIcon, XIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { Column } from '@/components/data/columns'
import { Avatar } from '@/components/layout/Avatar'
import { RelativeTime } from '@/components/RelativeTime'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Hint } from '@/components/ui/tooltip'
import { roleLabel } from '@/lib/roles'

import type { PasswordRequest } from './api'
import { BranchChips } from './BranchChips'

type Actions = {
  setTemporary: (request: PasswordRequest, opener: HTMLElement) => void
  askDismiss: (request: PasswordRequest, opener: HTMLElement) => void
}

/** Who asked, where they work, when, and the two answers: a temporary password, or dismiss. */
export function useRequestColumns({ setTemporary, askDismiss }: Actions): Column<PasswordRequest>[] {
  const { t } = useTranslation()
  return [
    {
      id: 'user',
      header: t('users.requester'),
      card: 'title',
      cell: ({ user }) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={user.name} tone="neutral" />
          <div className="min-w-0 leading-tight">
            <Link
              to={`/users/${user.id}`}
              className="block truncate font-medium underline-offset-4 hover:text-primary hover:underline"
            >
              {user.name}
            </Link>
            <span className="block truncate text-xs text-muted-foreground" dir="ltr">
              {user.username ? `@${user.username}` : user.phone}
            </span>
          </div>
        </div>
      ),
    },
    {
      id: 'role',
      header: t('users.role'),
      hideBelow: 'md',
      cell: ({ user }) => <Badge tone="outline">{roleLabel(user.role, t)}</Badge>,
    },
    {
      id: 'branches',
      header: t('users.branches'),
      hideBelow: 'lg',
      cell: ({ user }) => <BranchChips branches={user.branches} />,
    },
    {
      id: 'created_at',
      header: t('users.requestedAt'),
      className: 'text-sm text-muted-foreground',
      cell: (request) => <RelativeTime at={request.created_at} />,
    },
    {
      id: 'actions',
      header: t('users.actions'),
      srHeader: true,
      card: 'end',
      className: 'w-px whitespace-nowrap px-2 text-end',
      cell: (request) => (
        <div className="flex items-center justify-end gap-1">
          <Button size="sm" variant="outline" onClick={(event) => setTemporary(request, event.currentTarget)}>
            <KeyRoundIcon aria-hidden />
            <span className="max-sm:sr-only">{t('users.setTemporary')}</span>
          </Button>
          <Hint label={t('users.dismiss')}>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t('users.dismissTitle', { name: request.user.name })}
              onClick={(event) => askDismiss(request, event.currentTarget)}
            >
              <XIcon aria-hidden />
            </Button>
          </Hint>
        </div>
      ),
    },
  ]
}
