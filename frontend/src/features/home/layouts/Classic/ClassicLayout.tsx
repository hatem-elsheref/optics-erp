import { UserPlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { useAuth } from '@/lib/session'

import type { Dashboard } from '../../api'
import { FirstStepsCard } from '../../FirstStepsCard'
import { dayPart, firstName } from '../../greeting'
import { LayoutSwitch } from '../../shared/LayoutSwitch'
import { ShopLine } from '../../shared/ShopLine'
import { DashboardSkeleton } from './DashboardSkeleton'
import { KpiTiles } from './KpiTiles'
import { LatestActivity } from './LatestActivity'
import { NeedsAttention } from './NeedsAttention'

/** The greeting, the shop line, and the switch beside the primary action. */
function ClassicHeader({ tenant }: { tenant: Dashboard['tenant'] }) {
  const { t } = useTranslation()
  const { me, can } = useAuth()
  return (
    <PageHeader
      title={t(`home.greeting.${dayPart()}`, { name: firstName(me.name) })}
      description={<ShopLine tenant={tenant} />}
      actions={
        <>
          <LayoutSwitch />
          {can('users.manage') && (
            <Button asChild>
              <Link to="/users" state={{ add: true }}>
                <UserPlusIcon aria-hidden />
                {t('home.addStaff')}
              </Link>
            </Button>
          )}
        </>
      }
    />
  )
}

/**
 * The classic dashboard: first steps, the figures the shop really has, latest activity beside what needs attention.
 * Without `data` it is its own skeleton, under the same header (so the header's links stay put while it loads).
 */
export function ClassicLayout({ data }: { data?: Dashboard }) {
  const { me } = useAuth()
  return (
    <div className="flex flex-col gap-6">
      <ClassicHeader tenant={data?.tenant ?? me.tenant} />
      {data ? (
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
      ) : (
        <DashboardSkeleton />
      )}
    </div>
  )
}
