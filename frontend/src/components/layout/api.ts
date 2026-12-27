/** The shell's own requests. */
import { apiJson } from '@/api/http'
import type { Me } from '@/lib/session'

export const saveLocale = (locale: Me['locale']) =>
  apiJson<{ data: Me }>('/api/auth/preferences', { method: 'PUT', body: { locale } })
