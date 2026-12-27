import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { errorMessage } from '@/api/errors'
import { ApiError, apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'
import { Button } from '@/components/ui/button'
import type { Me } from '@/lib/session'

/** Switches at once, then saves it on the account. A read-only shop keeps the choice in this browser only. */
export function LanguageToggle() {
  const { t, i18n } = useTranslation()
  const client = useQueryClient()
  const save = useMutation({
    mutationFn: (locale: Me['locale']) =>
      apiJson<{ data: Me }>('/api/auth/preferences', { method: 'PUT', body: { locale } }),
    meta: { handlesError: true },
    onSuccess: ({ data }) => client.setQueryData(queryKeys.auth.me(), data),
    onError: (error) => {
      // 401 goes to sign-in and 402 shows the banner.
      if (error instanceof ApiError && (error.status === 401 || error.status === 402)) return
      toast.error(errorMessage(error))
    },
  })

  const toggle = () => {
    const next = i18n.language === 'ar' ? 'en' : 'ar'
    void i18n.changeLanguage(next)
    save.mutate(next)
  }

  return (
    <Button variant="ghost" size="sm" disabled={save.isPending} onClick={toggle}>
      {t('common.language')}
    </Button>
  )
}
