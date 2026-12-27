import type { TFunction } from 'i18next'
import { z } from 'zod'

/** The backend's rules (`ValidatesRoleInput`). The checklist only offers permissions that exist. */
export function roleSchema(t: TFunction) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, t('errors.required'))
      .max(255, t('errors.max', { max: 255 })),
    permissions: z.array(z.string()),
  })
}
