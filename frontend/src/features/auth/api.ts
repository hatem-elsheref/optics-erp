import { apiJson } from '@/api/http'
import type { Me } from '@/lib/session'

/** `login` is a mobile number (local or E.164) or a username. */
export type Credentials = { login: string; password: string; remember: boolean }

export const login = async (credentials: Credentials): Promise<Me> =>
  (await apiJson<{ data: Me }>('/api/auth/login', { body: credentials })).data
