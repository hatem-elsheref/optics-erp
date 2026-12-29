import type { TFunction } from 'i18next'
import { z } from 'zod'

import { latinDigits } from '@/lib/barcode'

const MAX_REORDER = 1_000_000

/** Mirrors `UpdateStockLevelRequest`. The reorder point is typed text, Arabic digits too; empty is none. */
export const shelfSchema = (t: TFunction) =>
  z.object({
    location: z
      .string()
      .trim()
      .max(40, t('errors.max', { max: 40 })),
    reorder_point: z
      .string()
      .transform((text) => latinDigits(text).trim())
      .pipe(
        z
          .string()
          .regex(/^\d*$/, t('errors.integer'))
          .refine((text) => Number(text) <= MAX_REORDER, t('errors.max', { max: MAX_REORDER })),
      ),
  })
