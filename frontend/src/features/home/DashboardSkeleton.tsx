import { CardSkeleton, Skeleton } from '@/components/ui/skeleton'

function PanelSkeleton({ rows, className }: { rows: number; className?: string }) {
  return (
    <div aria-hidden className={`rounded-2xl border bg-card ${className ?? ''}`}>
      <div className="flex items-center justify-between px-5 pt-5 pb-4">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-2.5 w-40" />
        </div>
        <Skeleton className="h-7 w-20 rounded-lg" />
      </div>
      <div className="divide-y border-t">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-3 px-5 py-3">
            <Skeleton className="size-9 shrink-0 rounded-xl" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-3" width={`${60 - ((i * 13) % 25)}%`} />
              <Skeleton className="h-2.5" width={`${38 - ((i * 7) % 15)}%`} />
            </div>
            <Skeleton className="h-2.5 w-14" />
          </div>
        ))}
      </div>
    </div>
  )
}

/** The dashboard's shape while it loads: four tiles, then the activity beside the attention list. */
export function DashboardSkeleton() {
  return (
    <>
      <CardSkeleton count={4} />
      <div className="grid gap-4 lg:grid-cols-3">
        <PanelSkeleton rows={6} className="lg:col-span-2" />
        <PanelSkeleton rows={3} />
      </div>
    </>
  )
}
