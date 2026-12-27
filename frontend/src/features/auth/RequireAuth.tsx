import { useQueryClient } from '@tanstack/react-query'
import { CloudOffIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router'

import { errorMessage } from '@/api/errors'
import { onTenantSuspended, onUnauthorized } from '@/api/http'
import { Loader } from '@/components/Loader'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useMe } from '@/lib/session'
import { logoutKey, useEndSession } from '@/lib/useSignOut'

import { AuthProvider } from './AuthProvider'

/** Layout route of everything behind sign-in. The one place that listens for 401 and 402. */
export function RequireAuth() {
  const { t } = useTranslation()
  const { pathname, search, hash } = useLocation()
  const endSession = useEndSession()
  const client = useQueryClient()
  const [writeRefused, setWriteRefused] = useState(false)
  const me = useMe()

  useEffect(
    () =>
      onUnauthorized(() => {
        const signingOut = client.isMutating({ mutationKey: logoutKey }) > 0
        endSession(signingOut ? undefined : pathname + search + hash)
      }),
    [client, endSession, pathname, search, hash],
  )
  useEffect(() => onTenantSuspended(() => setWriteRefused(true)), [])

  // A failed refresh keeps the screen: what we know about the person still holds.
  if (me.data) {
    return (
      <AuthProvider me={me.data} writeRefused={writeRefused}>
        <Outlet />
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
