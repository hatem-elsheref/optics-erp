import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { cairoDay, isPast, msUntil } from '@/lib/time'

import type { Dashboard } from '../api'

/** Days before the trial's end from which the shop line says so too ("needs attention" always does). */
export const TRIAL_BADGE_DAYS = 3

const DAY = 86_400_000

/** The shop's name, today in Cairo, and the trial when it is about to end or has ended. */
export function ShopLine({ tenant }: { tenant: Dashboard['tenant'] }) {
  const { t, i18n } = useTranslation()
  const ends = tenant.status === 'trial' ? tenant.trial_ends_at : null
  const trialEnded = ends !== null && isPast(ends)
  const trialSoon = ends !== null && msUntil(ends) <= TRIAL_BADGE_DAYS * DAY
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <bdi className="font-medium text-foreground">{tenant.name}</bdi>
      <span aria-hidden>·</span>
      <span>{cairoDay(i18n.language)}</span>
      {ends !== null && trialSoon && (
        <Badge tone="warning" dot className="ms-1">
          {trialEnded ? t('home.trialEnded') : t('home.trial', { date: cairoDay(i18n.language, ends, true) })}
        </Badge>
      )}
    </span>
  )
}
