import { CalendarDaysIcon, HistoryIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { cairoClock, cairoDay } from '@/lib/time'

import type { Dashboard } from '../../api'
import { AttentionChips } from '../../shared/AttentionChips'
import { LayoutSwitch } from '../../shared/LayoutSwitch'
import { PlanRows } from '../../shared/PlanMeters'
import { useNow } from '../../shared/useNow'
import { useFacts } from '../../shared/useSayContext'
import { DayCard } from './DayCard'
import { LatestEvents } from './LatestEvents'
import { TimelineHeadline } from './TimelineHeadline'

function MetaLine() {
  const { i18n } = useTranslation()
  const now = new Date(useNow()).toISOString()
  return (
    <div className="flex items-center gap-3">
      <p className="flex flex-1 items-center gap-2 text-sm text-muted-foreground tabular-nums">
        <CalendarDaysIcon aria-hidden className="size-4" />
        {cairoDay(i18n.language)} · {cairoClock(now, i18n.language)}
      </p>
      <LayoutSwitch />
    </div>
  )
}

/** "Today in the shop": the day in one sentence, what needs attention, then the day on a time axis. */
export function TimelineLayout({ data }: { data: Dashboard }) {
  const { t } = useTranslation()
  const { facts } = useFacts(data)
  const today = data.today
  const plan = data.staff || data.branches || data.tenant.status === 'trial'

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4">
        <MetaLine />
        <TimelineHeadline facts={facts} />
        <AttentionChips items={data.attention} />
      </header>
      {today ? (
        <DayCard today={today} />
      ) : (
        <EmptyState
          icon={HistoryIcon}
          title={t('home.timeline.noAudit')}
          description={t('home.timeline.noAuditHint')}
        />
      )}
      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {today && <LatestEvents events={today.events} />}
        {plan && (
          <section aria-labelledby="timeline-plan" className={today ? 'lg:border-s lg:ps-8' : 'lg:col-start-2'}>
            <h2 id="timeline-plan" className="text-sm font-bold text-muted-foreground">
              {t('home.plan.title')}
            </h2>
            <PlanRows data={data} />
          </section>
        )}
      </div>
    </div>
  )
}

export function TimelineSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <Skeleton className="h-3 w-48" />
        <span className="flex-1" />
        <LayoutSwitch />
      </div>
      <Skeleton className="h-8 w-11/12" />
      <Skeleton className="h-8 w-1/2" />
      <div className="flex gap-2">
        <Skeleton className="h-9 w-48 rounded-full" />
        <Skeleton className="h-9 w-40 rounded-full" />
      </div>
      <div aria-hidden className="flex h-80 flex-col justify-around rounded-2xl border bg-card px-6">
        {[0, 1, 2].map((lane) => (
          <div key={lane} className="flex items-center gap-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-px flex-1" />
          </div>
        ))}
      </div>
    </div>
  )
}
