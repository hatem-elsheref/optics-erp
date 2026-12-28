import { Skeleton } from '@/components/ui/skeleton'

import type { Dashboard } from '../../api'
import { LayoutSwitch } from '../../shared/LayoutSwitch'
import { BriefArticle } from './BriefArticle'
import { BriefRail } from './BriefRail'

const grid = 'grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] xl:gap-16'

/** "Today's brief": an editorial column written from the data, with the setup and the plan in a rail. */
export function BriefLayout({ data }: { data: Dashboard }) {
  return (
    <div className={grid}>
      <BriefArticle data={data} aside={<LayoutSwitch />} />
      <BriefRail data={data} />
    </div>
  )
}

/** The brief's shape while it loads: a kicker, two headline lines, a lead, a numbered section; the rail. */
export function BriefSkeleton() {
  return (
    <div className={grid}>
      <div className="flex max-w-[44rem] flex-col gap-5">
        <div className="flex items-center gap-4">
          <Skeleton className="h-3 w-20" />
          <span aria-hidden className="h-px flex-1 bg-border" />
          <LayoutSwitch />
        </div>
        <Skeleton className="h-9 w-11/12" />
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="mt-2 h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="mt-6 h-3 w-24" />
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex items-center gap-4 border-t py-4">
            <Skeleton className="size-2 rounded-full" />
            <Skeleton className="h-4" width={`${80 - row * 15}%`} />
          </div>
        ))}
      </div>
      <div aria-hidden className="flex flex-col gap-4">
        <div className="h-48 rounded-2xl border bg-card" />
        <div className="h-40 rounded-2xl border bg-card" />
      </div>
    </div>
  )
}
