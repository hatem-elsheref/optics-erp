import { ActivityIcon, BuildingIcon, ShieldAlertIcon, UsersIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/lib/session'
import { cairoToday } from '@/lib/time'

import type { Dashboard, Usage } from './api'
import { KpiTile, NEAR_LIMIT } from './KpiTile'

/** Failed sign-ins in a day at which the tile turns to warning (the server's attention item fires at the same). */
export const FAILED_LOGINS_WARNING = 3

/** "Near the limit" from 90%, "at the limit" when full; nothing below. */
function limitWarning(usage: Usage, t: ReturnType<typeof useTranslation>['t']): string | undefined {
  if (usage.active >= usage.max) return t('home.kpi.atLimit')
  if (usage.max > 0 && usage.active / usage.max >= NEAR_LIMIT) return t('home.kpi.nearLimit')
  return undefined
}

/** A tile for each block the server sent: the viewer may not see the others. */
export function KpiTiles({ data }: { data: Dashboard }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const { staff, branches, activity } = data
  if (!staff && !branches && !activity) return null
  const today = cairoToday()

  return (
    <section aria-label={t('home.kpis')} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      {staff && (
        <KpiTile
          label={t('home.kpi.staff')}
          icon={UsersIcon}
          value={staff.active}
          max={staff.max}
          hint={t('home.kpi.staffOf', { max: staff.max })}
          warning={limitWarning(staff, t)}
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
          warning={limitWarning(branches, t)}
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
