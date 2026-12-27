import { useMutation } from '@tanstack/react-query'

import { changePassword } from './api'

/** The form shows the failure itself. */
export const useChangePassword = (onError: (error: Error) => void) =>
  useMutation({
    mutationFn: changePassword,
    meta: { done: 'profile.passwordChanged', handlesError: true },
    onError,
  })
