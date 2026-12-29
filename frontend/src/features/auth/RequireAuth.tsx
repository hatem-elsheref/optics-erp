import { useQueryClient } from '@tanstack/react-query'
import { CloudOffIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useLocation } from 'react-router'

import { errorMessage } from '@/api/errors'
import { onPasswordChangeRequired, onTenantSuspended, onUnauthorized } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'
import { Deferred } from '@/components/Deferred'
import { lazyNamed } from '@/lib/lazyNamed'
import { Loader } from '@/components/Loader'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useMe, type Me } from '@/lib/session'
import { logoutKey, useEndSession } from '@/lib/useSignOut'

import { AuthProvider } from './AuthProvider'
import { CHANGE_PASSWORD_PATH, localPath } from './localPath'

// With the dialog library: wanted only once a session has ended.
const SessionExpiredDialog = lazyNamed(() => import('./SessionExpiredDialog'), 'SessionExpiredDialog')

/**
 * Layout route of everything behind sign-in. The one place that listens for 401, 402 and 403
 * `password_change_required`. An account with a temporary password is held on the change-password page.
 */
export function RequireAuth() {
  const { t } = useTranslation()
  const { pathname, search, hash, state } = useLocation()
  const endSession = useEndSession()
  const client = useQueryClient()
  const [writeRefused, setWriteRefused] = useState(false)
  const [expired, setExpired] = useState(false)
  const me = useMe()
  const signedIn = me.data !== undefined

  useEffect(
    () =>
      onUnauthorized(() => {
        const signingOut = client.isMutating({ mutationKey: logoutKey }) > 0
        // Ended under an open screen: say so and keep the page; otherwise straight to sign-in.
        if (signedIn && !signingOut) setExpired(true)
        else endSession(signingOut ? undefined : pathname + search + hash)
      }),
    [client, endSession, pathname, search, hash, signedIn],
  )
  useEffect(() => onTenantSuspended(() => setWriteRefused(true)), [])
  // The server says a new password comes first (set meanwhile by a manager): the guard below takes it from here.
  useEffect(
    () =>
      onPasswordChangeRequired(() =>
        client.setQueryData<Me>(queryKeys.auth.me(), (old) => old && { ...old, must_change_password: true }),
      ),
    [client],
  )

  // A failed refresh keeps the screen: what we know about the person still holds.
  if (me.data) {
    const onChangePage = pathname === CHANGE_PASSWORD_PATH
    if (me.data.must_change_password && !onChangePage) {
      return <Navigate to={CHANGE_PASSWORD_PATH} replace state={{ from: pathname + search + hash }} />
    }
    if (!me.data.must_change_password && onChangePage) {
      return <Navigate to={localPath((state as { from?: string } | null)?.from)} replace />
    }
    return (
      <AuthProvider me={me.data} writeRefused={writeRefused}>
        <Outlet />
        {/* Without the dialog every request would go on being refused: then straight to sign-in. */}
        {expired && (
          <Deferred onFail={() => endSession(pathname + search + hash)}>
            <SessionExpiredDialog onSignIn={() => endSession(pathname + search + hash)} />
          </Deferred>
        )}
      </AuthProvider>
    )
  }

  if (me.isError && !me.isFetching) {
    return (
      <main className="grid min-h-dvh place-items-center p-6">
        <EmptyState
          tone="danger"
          icon={CloudOffIcon}
          title={errorMessage(me.error)}
          action={<Button onClick={() => void me.refetch()}>{t('common.retry')}</Button>}
          className="w-full max-w-md"
        />
      </main>
    )
  }

  return <Loader fullscreen />
}
