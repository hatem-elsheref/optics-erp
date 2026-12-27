import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'
import type { Me } from '@/lib/session'

import { saveLocale } from './api'

export function useSaveLocale() {
  const client = useQueryClient()
  return useMutation({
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
}
