import type { TFunction } from 'i18next'
import { z } from 'zod'

import { newPassword } from '@/lib/password'

export const ownPasswordSchema = (t: TFunction) =>
  z
    .object({
      current_password: z.string().min(1, t('errors.required')),
      password: newPassword(t),
      password_confirmation: z.string(),
    })
    .refine((values) => values.password === values.password_confirmation, {
      path: ['password_confirmation'],
      message: t('errors.confirmed'),
    })
