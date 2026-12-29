import type { TFunction } from 'i18next'
import { z } from 'zod'

import { BRANCH_KINDS } from '@/lib/branches'

/** The backend's rules (`BranchRules`), so most mistakes are caught before sending. */
export function branchSchema(t: TFunction) {
  const required = t('errors.required')
  const atMost = (max: number) => z.string().trim().max(max, t('errors.max', { max }))

  return z.object({
    code: atMost(16)
      .min(1, required)
      .regex(/^[A-Za-z0-9_-]*$/, t('errors.alpha_dash')),
    name: atMost(255).min(1, required),
    kind: z.enum(BRANCH_KINDS),
    phone: atMost(255),
    address: atMost(255),
  })
}
