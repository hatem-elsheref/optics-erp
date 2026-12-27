import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { screens } from '@/components/layout/screens'
import { Button } from '@/components/ui/button'

import type { User } from './api'

export type Action = 'edit' | 'toggle' | 'reset'

type Props = {
  user: User
  /** The actor's own row: no switching off, and the password is changed from the profile. */
  self: boolean
  /** A change of state is on its way. */
  busy: boolean
  /** `opener` gets the focus back when the dialog closes. */
  onAction: (action: Action, user: User, opener: HTMLElement) => void
}

export function UserActions({ user, self, busy, onAction }: Props) {
  const { t } = useTranslation()

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={(event) => onAction('edit', user, event.currentTarget)}>
        {t('common.edit')}
      </Button>
      {self ? (
        <span className="text-xs text-muted-foreground">
          {t('users.ownPassword')}{' '}
          <Link to={screens.profile.path} className="underline">
            {t('users.profile')}
          </Link>
        </span>
      ) : (
        <>
          <Button variant="ghost" size="sm" onClick={(event) => onAction('reset', user, event.currentTarget)}>
            {t('users.resetPassword')}
          </Button>
          {/* Stays focusable while a change is on its way, so the keyboard keeps its place. */}
          <Button
            variant="ghost"
            size="sm"
            aria-disabled={busy || undefined}
            onClick={(event) => onAction('toggle', user, event.currentTarget)}
          >
            {t(user.is_active ? 'users.deactivate' : 'users.activate')}
          </Button>
        </>
      )}
    </div>
  )
}
