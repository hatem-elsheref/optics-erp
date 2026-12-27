import { MutationCache, QueryClient } from '@tanstack/react-query'
import type { ParseKeys } from 'i18next'
import { toast } from 'sonner'

import i18n from '@/i18n'

import { errorMessage } from './errors'
import { ApiError } from './http'

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      /** Translation key of the toast shown on success. */
      done?: ParseKeys
      /** The screen shows the failure itself (a form using `applyServerErrors`), so no toast here. */
      handlesError?: boolean
    }
  }
}

const mutationToasts = () =>
  new MutationCache({
    onSuccess: (_data, _variables, _context, mutation) => {
      const done = mutation.meta?.done
      if (done) toast.success(i18n.t(done) as string)
    },
    onError: (error, _variables, _context, mutation) => {
      // 401 sends the person to sign in, which says enough.
      if (mutation.meta?.handlesError || (error instanceof ApiError && error.status === 401)) return
      toast.error(errorMessage(error))
    },
  })

export const createQueryClient = () =>
  new QueryClient({
    mutationCache: mutationToasts(),
    defaultOptions: {
      queries: {
        networkMode: 'online',
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // A refusal (4xx) will be refused again. No answer (0) and 5xx may pass.
        retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      },
      mutations: { networkMode: 'online' },
    },
  })
