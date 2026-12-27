import type { TFunction } from 'i18next'
import { z } from 'zod'

/** The backend's rule for any new password. Not trimmed: it is kept as typed. */
export const newPassword = (t: TFunction) =>
  z
    .string()
    .min(8, t('errors.min', { min: 8 }))
    .max(255, t('errors.max', { max: 255 }))
