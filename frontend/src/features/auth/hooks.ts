import { useMutation, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'
import i18n, { switchLanguage } from '@/i18n'
import { changeOwnPassword } from '@/lib/password'
import { loadBranch, type Me } from '@/lib/session'

import { login, requestPasswordReset } from './api'

/** Signs in and starts from a clean cache. The screen shows the failure itself. */
export function useLogin() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: login,
    meta: { handlesError: true },
    onSuccess: (me) => {
      client.clear()
      client.setQueryData(queryKeys.auth.me(), me)
      loadBranch(me)
      if (me.locale !== i18n.language) void switchLanguage(me.locale)
    },
  })
}

/** Forgot password. The screen shows the failure itself. */
export const useRequestPasswordReset = () =>
  useMutation({ mutationFn: requestPasswordReset, meta: { handlesError: true } })

/** The first password of one's own. Clears the flag in the cached `me`, so the guard lets the app open. */
export function useChooseOwnPassword() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: changeOwnPassword,
    meta: { handlesError: true },
    onSuccess: () =>
      client.setQueryData<Me>(queryKeys.auth.me(), (old) => old && { ...old, must_change_password: false }),
  })
}
