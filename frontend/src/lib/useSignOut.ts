import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useNavigate } from 'react-router'

import { apiJson } from '@/api/http'

import { branchStore } from './branchStore'

/** Forgets everything about the person and shows sign-in. `from` is where to come back to. */
export function useEndSession() {
  const client = useQueryClient()
  const navigate = useNavigate()
  return useCallback(
    (from?: string) => {
      client.clear()
      branchStore.clear()
      void navigate('/login', { replace: true, state: from ? { from } : null })
    },
    [client, navigate],
  )
}

/** Marks a sign-out in progress: a 401 then keeps no page to return to, which would be the next person's. */
export const logoutKey = ['logout'] as const

export function useLogout() {
  const endSession = useEndSession()
  return useMutation({
    mutationKey: logoutKey,
    mutationFn: () => apiJson('/api/auth/logout', { method: 'POST' }),
    onSuccess: () => endSession(),
  })
}
