import { KeyRoundIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { RelativeTime } from '@/components/RelativeTime'
import { Button } from '@/components/ui/button'

import { useAllRoles } from '@/lib/roles'

import { useUserAccess } from './access'
import type { User } from './api'
import { usePendingRequestOf } from './hooks'
import { useRequestDialogs } from './useRequestDialogs'

/** On a person's page while they wait for a new password: when they asked, and the same two answers as the list. */
export function PendingRequestBanner({ user }: { user: User }) {
  const { t } = useTranslation()
  const { isSelf, outOfReach } = useUserAccess()
  const roles = useAllRoles().data ?? []
  // Only someone this person may answer for (the list shows the same set).
  const pending = isSelf(user) || outOfReach(user, roles) ? null : user.pending_password_request
  const request = usePendingRequestOf(user.id, Boolean(pending))
  const { setTemporary, askDismiss, dialogs } = useRequestDialogs()
  if (!pending) return null

  return (
    <section
      aria-label={t('users.pendingBadge')}
      className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-warning/30 bg-warning/8 p-4 sm:p-5"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning/15 text-warning">
        <KeyRoundIcon aria-hidden className="size-4.5" strokeWidth={1.9} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">
          {t('users.pendingBanner', { name: user.name })}
          <span className="mx-1.5 text-muted-foreground">·</span>
          <RelativeTime at={pending.created_at} className="font-medium text-muted-foreground" />
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t('users.pendingBannerHint')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {request && (
          <Button variant="ghost" onClick={(event) => askDismiss(request, event.currentTarget)}>
            {t('users.dismiss')}
          </Button>
        )}
        <Button onClick={(event) => setTemporary(user, event.currentTarget)}>
          <KeyRoundIcon aria-hidden />
          {t('users.setTemporary')}
        </Button>
      </div>
      {dialogs}
    </section>
  )
}
