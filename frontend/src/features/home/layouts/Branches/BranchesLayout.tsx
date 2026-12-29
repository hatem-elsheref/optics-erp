import { BuildingIcon, InfoIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/lib/session'

import type { Dashboard } from '../../api'
import { AttentionChips } from '../../shared/AttentionChips'
import { LayoutSwitch } from '../../shared/LayoutSwitch'
import { PlanInline } from '../../shared/PlanMeters'
import { BriefArticle } from '../Brief/BriefArticle'
import { EmptySlots, UnassignedStrip } from './Aside'
import { BranchPanel } from './BranchPanel'
import { openSlots } from './slots'

/** What the active branch itself should act on, shown above its panels. */
const BRANCH_CODES: string[] = ['low_stock', 'transfers_incoming']

function Header({ data }: { data?: Dashboard }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
      <PageHeader title={t('home.branches.title')} description={t('home.branches.description')} />
      <div className="flex items-start gap-6">
        {data && <PlanInline data={data} />}
        <LayoutSwitch />
      </div>
    </div>
  )
}

/** Without users.manage there is no staff to show: say so calmly, then the brief in its place. */
function NoAccess({ data }: { data: Dashboard }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-start gap-3 rounded-2xl border bg-card px-5 py-4">
        <InfoIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <div className="flex-1">
          <p className="text-sm font-bold">{t('home.branches.noAccess')}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{t('home.branches.noAccessHint')}</p>
        </div>
        <LayoutSwitch />
      </div>
      <BriefArticle data={data} />
    </div>
  )
}

/** "Your branches": each branch a storefront with who is in and how its day goes, the plan's empty places beside. */
export function BranchesLayout({ data }: { data: Dashboard }) {
  const { t } = useTranslation()
  const { me } = useAuth()
  const branches = data.branches_today
  if (!branches) return <NoAccess data={data} />
  const events = data.today?.events ?? null
  const slots = openSlots(data, me.tenant.max_branches)
  const max = data.branches?.max ?? me.tenant.max_branches
  const unassigned = data.unassigned_users ?? []
  const single = branches.length === 1

  return (
    <div className="flex flex-col gap-6">
      <Header data={data} />
      {/* The count is of the branch in use; the panels below say the rest branch by branch. */}
      <AttentionChips items={data.attention.filter((item) => BRANCH_CODES.includes(item.code))} />
      {branches.length === 0 ? (
        <EmptyState icon={BuildingIcon} title={t('home.branches.none')} description={t('home.branches.noneHint')} />
      ) : single ? (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <BranchPanel branch={branches[0]!} events={events} index={0} />
          <div className="flex flex-col gap-4">
            <EmptySlots count={slots} max={max} />
            <UnassignedStrip people={unassigned} />
          </div>
        </div>
      ) : (
        <>
          <div className="grid items-start gap-4 xl:grid-cols-2">
            {branches.map((branch, index) => (
              <BranchPanel key={branch.id} branch={branch} events={events} index={index} />
            ))}
          </div>
          <EmptySlots count={slots} max={max} className="sm:grid-cols-3" />
          <UnassignedStrip people={unassigned} />
        </>
      )}
    </div>
  )
}

export function BranchesSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Header />
      <div aria-hidden className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="overflow-hidden rounded-2xl border bg-card">
          <span className="awning block h-3.5" data-muted="" />
          <div className="flex items-center gap-3 border-b p-5">
            <Skeleton className="size-11 rounded-xl" />
            <Skeleton className="h-4 w-40" />
          </div>
          <div className="grid gap-6 p-5 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="flex items-center gap-3">
                  <Skeleton className="size-9 rounded-full" />
                  <Skeleton className="h-3" width={`${60 - row * 8}%`} />
                </div>
              ))}
            </div>
            <Skeleton className="h-40" />
          </div>
        </div>
        <div className="min-h-44 rounded-2xl border border-dashed" />
      </div>
    </div>
  )
}
