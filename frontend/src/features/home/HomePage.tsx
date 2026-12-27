import { TriangleAlertIcon, UserPlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { errorMessage } from '@/api/errors'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { useAuth } from '@/lib/session'
import { cairoDay, isPast, msUntil } from '@/lib/time'

import type { Dashboard } from './api'
import { DashboardSkeleton } from './DashboardSkeleton'
import { dayPart, firstName } from './greeting'
import { useDashboard } from './hooks'
import { KpiTiles } from './KpiTiles'
import { LatestActivity } from './LatestActivity'
import { NeedsAttention } from './NeedsAttention'
import { FirstStepsCard } from './FirstStepsCard'

/** Days before the trial's end from which the greeting says so too ("needs attention" always does). */
export const TRIAL_BADGE_DAYS = 3

const DAY = 86_400_000

/** The shop's name, today in Cairo, and the trial when it is about to end or has ended. */
function ShopLine({ tenant }: { tenant: Dashboard['tenant'] }) {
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

function Body({ data }: { data: Dashboard }) {
  return (
    <>
      <FirstStepsCard data={data} />
      <KpiTiles data={data} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        {data.activity && <LatestActivity events={data.activity.latest} className="lg:col-span-2" />}
        {/* First on a phone: what needs doing before what happened. */}
        <NeedsAttention
          items={data.attention}
          className={data.activity ? 'order-first lg:order-none' : 'lg:col-span-3'}
        />
      </div>
    </>
  )
}

/** Home: a greeting, the figures the shop really has, its latest activity and what needs attention. */
export function HomePage() {
  const { t } = useTranslation()
  const { me, can } = useAuth()
  const dashboard = useDashboard()
  const tenant = dashboard.data?.tenant ?? me.tenant

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t(`home.greeting.${dayPart()}`, { name: firstName(me.name) })}
        description={<ShopLine tenant={tenant} />}
        actions={
          can('users.manage') && (
            <Button asChild>
              <Link to="/users" state={{ add: true }}>
                <UserPlusIcon aria-hidden />
                {t('home.addStaff')}
              </Link>
            </Button>
          )
        }
      />
      {dashboard.data ? (
        <Body data={dashboard.data} />
      ) : dashboard.isError ? (
        <EmptyState
          tone="danger"
          icon={TriangleAlertIcon}
          title={t('home.error')}
          description={errorMessage(dashboard.error)}
          action={
            <Button
              variant="outline"
              loading={dashboard.isFetching}
              aria-disabled={dashboard.isFetching || undefined}
              onClick={() => !dashboard.isFetching && void dashboard.refetch()}
            >
              {t('common.retry')}
            </Button>
          }
        />
      ) : (
        <DashboardSkeleton />
      )}
    </div>
  )
}
