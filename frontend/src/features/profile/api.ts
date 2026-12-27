import { apiJson } from '@/api/http'

/** Backend `ChangeOwnPasswordRequest`. It signs out every other device. */
export type PasswordChange = { current_password: string; password: string; password_confirmation: string }

export const changePassword = (body: PasswordChange) => apiJson<void>('/api/auth/password', { method: 'PUT', body })
