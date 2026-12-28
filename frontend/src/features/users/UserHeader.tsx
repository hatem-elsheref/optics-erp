import { KeyRoundIcon, PencilIcon, PowerIcon, PowerOffIcon, ShieldAlertIcon, UserRoundIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Avatar } from '@/components/layout/Avatar'
import { screens } from '@/components/layout/screens'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAllRoles, roleLabel } from '@/lib/roles'

import { useUserAccess } from './access'
import type { User } from './api'
import type { UserAction } from './useUserDialogs'

type Props = { user: User; act: (action: UserAction, user: User, opener: HTMLElement) => void; busy: boolean }

/** Who this is (avatar, name, role, status) and what may be done to them, by the same rules as the list. */
export function UserHeader({ user, act, busy }: Props) {
  const { t } = useTranslation()
  const { isSelf, outOfReach } = useUserAccess()
  const roles = useAllRoles().data ?? []
  const self = isSelf(user)
  const beyond = outOfReach(user, roles)

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <Avatar name={user.name} tone={self ? 'primary' : 'neutral'} className="size-14 text-xl" />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-extrabold tracking-tight">{user.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <Badge tone="outline">{roleLabel(user.role, t)}</Badge>
            <Badge tone={user.is_active ? 'success' : 'neutral'} dot>
              {t(user.is_active ? 'users.active' : 'users.inactive')}
            </Badge>
            {self && <Badge tone="primary">{t('users.you')}</Badge>}
            {user.username && (
              <span dir="ltr" className="text-sm text-muted-foreground">
                @{user.username}
              </span>
            )}
          </div>
        </div>
      </div>
      {beyond ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <ShieldAlertIcon aria-hidden className="size-4" />
          {t('users.beyond')}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {self ? (
            <Button asChild variant="outline">
              <Link to={screens.profile.path}>
                <UserRoundIcon aria-hidden />
                {t('users.profile')}
              </Link>
            </Button>
          ) : (
            <>
              <Button
                variant={user.is_active ? 'destructive-ghost' : 'outline'}
                aria-disabled={busy || undefined}
                onClick={(event) => act('toggle', user, event.currentTarget)}
              >
                {user.is_active ? <PowerOffIcon aria-hidden /> : <PowerIcon aria-hidden />}
                {t(user.is_active ? 'users.deactivate' : 'users.activate')}
              </Button>
              <Button variant="outline" onClick={(event) => act('reset', user, event.currentTarget)}>
                <KeyRoundIcon aria-hidden />
                {t('users.resetPassword')}
              </Button>
            </>
          )}
          <Button onClick={(event) => act('edit', user, event.currentTarget)}>
            <PencilIcon aria-hidden />
            {t('common.edit')}
          </Button>
        </div>
      )}
    </div>
  )
}
