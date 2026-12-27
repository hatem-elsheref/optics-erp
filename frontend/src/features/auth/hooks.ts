import { useMutation, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'
import i18n from '@/i18n'
import { loadBranch } from '@/lib/session'

import { login } from './api'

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
      if (me.locale !== i18n.language) void i18n.changeLanguage(me.locale)
    },
  })
}
