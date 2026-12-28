import { ActivityIcon, BuildingIcon, ShieldAlertIcon, UsersIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/lib/session'
import { cairoToday } from '@/lib/time'

import type { Dashboard, Usage } from '../../api'
import { KpiTile, NEAR_LIMIT } from './KpiTile'

/** Failed sign-ins in a day at which the tile turns to warning (the server's attention item fires at the same). */
export const FAILED_LOGINS_WARNING = 3

/** "Near the limit" from 90%, "at the limit" when full; nothing below. */
function limitWarning(usage: Usage, words: { at: string; near: string }): string | undefined {
  if (usage.active >= usage.max) return words.at
  if (usage.max > 0 && usage.active / usage.max >= NEAR_LIMIT) return words.near
  return undefined
}

/** A tile for each block the server sent: the viewer may not see the others. */
export function KpiTiles({ data }: { data: Dashboard }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const { staff, branches, activity } = data
  if (!staff && !branches && !activity) return null
  const today = cairoToday()
  const words = { at: t('home.kpi.atLimit'), near: t('home.kpi.nearLimit') }

  return (
    <section aria-label={t('home.kpis')} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      {staff && (
        <KpiTile
          label={t('home.kpi.staff')}
          icon={UsersIcon}
          value={staff.active}
          max={staff.max}
          hint={t('home.kpi.staffOf', { max: staff.max })}
          warning={limitWarning(staff, words)}
          to="/users"
        />
      )}
      {branches && (
        <KpiTile
          label={t('home.kpi.branches')}
          icon={BuildingIcon}
          value={branches.active}
          max={branches.max}
          hint={t('home.kpi.branchesOf', { max: branches.max })}
          warning={limitWarning(branches, words)}
          to={can('branches.manage') ? '/branches' : undefined}
        />
      )}
      {activity && (
        <KpiTile
          label={t('home.kpi.today')}
          icon={ActivityIcon}
          value={activity.today}
          hint={t('home.kpi.todayHint')}
          to={`/audit?from=${today}&to=${today}`}
        />
      )}
      {activity && (
        <KpiTile
          label={t('home.kpi.failed')}
          icon={ShieldAlertIcon}
          value={activity.failed_logins_24h}
          hint={t('home.kpi.failedHint')}
          warning={activity.failed_logins_24h >= FAILED_LOGINS_WARNING ? t('home.kpi.failedHigh') : undefined}
          to="/audit?event=auth.login_failed"
        />
      )}
    </section>
  )
}
