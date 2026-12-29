import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { errorMessage } from '@/api/errors'
import { ApiError, apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'
import { switchLanguage, type Language } from '@/i18n'

import type { Me } from './session'

const saveLocale = (locale: Language) =>
  apiJson<{ data: Me }>('/api/auth/preferences', { method: 'PUT', body: { locale } })

/** Switches at once, then saves it on the account. A read-only shop keeps the choice in this browser only. */
export function useLanguageSwitch() {
  const { i18n } = useTranslation()
  const client = useQueryClient()
  const save = useMutation({
    mutationFn: saveLocale,
    meta: { handlesError: true },
    // Only over a person still there: an answer after sign-out must not bring them back.
    onSuccess: ({ data }) => client.setQueryData<Me>(queryKeys.auth.me(), (old) => old && data),
    onError: (error) => {
      // 401 goes to sign-in and 402 shows the banner.
      if (error instanceof ApiError && (error.status === 401 || error.status === 402)) return
      toast.error(errorMessage(error))
    },
  })
  const language: Language = i18n.language === 'en' ? 'en' : 'ar'

  const change = (next: Language) => {
    if (next === language || save.isPending) return
    void switchLanguage(next).then((switched) => {
      if (switched) save.mutate(next)
    })
  }

  return { language, change, pending: save.isPending }
}
