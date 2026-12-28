import type { HomeLayout } from '@/lib/appearance'
import { cn } from '@/lib/utils'

/** A text line in the picture. */
const Bar = ({ className }: { className?: string }) => (
  <span className={cn('block h-1 rounded-full bg-foreground/25', className)} />
)

function Brief() {
  return (
    <span className="flex h-full gap-1.5">
      <span className="flex flex-1 flex-col gap-1">
        <span className="block h-1.5 w-4/5 rounded-full bg-foreground/60" />
        <span className="block h-1.5 w-3/5 rounded-full bg-foreground/60" />
        <Bar className="mt-0.5 w-11/12" />
        <Bar className="w-3/4" />
        <span className="mt-auto flex items-center gap-1">
          <span className="size-1 rounded-full bg-warning" />
          <Bar className="flex-1" />
        </span>
        <span className="flex items-center gap-1">
          <span className="size-1 rounded-full bg-primary" />
          <Bar className="w-2/3" />
        </span>
      </span>
      <span className="flex w-1/4 flex-col gap-1 rounded-sm border-s border-border ps-1">
        <Bar className="w-3/4" />
        <span className="block h-0.5 rounded-full bg-primary" />
        <Bar className="w-1/2" />
      </span>
    </span>
  )
}

function Timeline() {
  const dots = [12, 22, 30, 52, 70, 84]
  return (
    <span className="flex h-full flex-col gap-1">
      <span className="block h-1.5 w-3/4 rounded-full bg-foreground/60" />
      <span className="flex gap-1">
        <span className="h-1.5 w-6 rounded-full bg-warning/40" />
        <span className="h-1.5 w-5 rounded-full bg-muted-foreground/30" />
      </span>
      <span className="relative mt-0.5 flex-1 rounded-sm border bg-card">
        {dots.map((at, index) => (
          <span
            key={at}
            className={cn(
              'absolute size-1 rounded-full',
              index === 3
                ? 'top-[55%] bg-warning'
                : index === 5
                  ? 'top-[80%] bg-muted-foreground'
                  : 'top-[25%] bg-primary',
            )}
            style={{ insetInlineEnd: `${at}%` }}
          />
        ))}
        <span className="absolute inset-y-0.5 w-px bg-primary" style={{ insetInlineEnd: '92%' }} />
      </span>
    </span>
  )
}

function Launcher() {
  return (
    <span className="flex h-full flex-col items-center gap-1">
      <span className="block h-1.5 w-1/2 rounded-full bg-foreground/60" />
      <span className="flex w-4/5 flex-1 flex-col gap-0.5 rounded-sm border bg-card p-1">
        <span className="flex h-1.5 items-center gap-0.5 border-b border-border pb-1">
          <span className="size-1 rounded-full bg-primary" />
          <Bar className="w-1/2" />
        </span>
        <span className="block h-1.5 rounded-sm bg-muted" />
        <Bar className="w-2/3" />
        <span className="mt-auto flex gap-0.5">
          <span className="h-1.5 w-4 rounded-sm border border-dashed border-muted-foreground/40" />
          <span className="h-1.5 w-4 rounded-sm border border-dashed border-muted-foreground/40" />
        </span>
      </span>
    </span>
  )
}

function Branches() {
  return (
    <span className="flex h-full gap-1">
      <span className="flex flex-1 flex-col overflow-hidden rounded-sm border bg-card">
        <span className="awning block h-1.5" />
        <span className="flex flex-1 gap-1 p-1">
          <span className="flex flex-1 flex-col gap-0.5">
            <Bar />
            <Bar className="w-3/4" />
            <Bar className="w-1/2" />
          </span>
          <span className="flex flex-1 items-end gap-0.5">
            {[40, 80, 55, 70, 100].map((h, index) => (
              <span
                key={h}
                className={cn('flex-1 rounded-t-[1px]', index === 4 ? 'bg-primary' : 'bg-primary/40')}
                style={{ height: `${h}%` }}
              />
            ))}
          </span>
        </span>
      </span>
      <span className="w-1/4 rounded-sm border border-dashed border-muted-foreground/40" />
    </span>
  )
}

function Classic() {
  return (
    <span className="flex h-full flex-col gap-1">
      <span className="grid grid-cols-4 gap-0.5">
        {[0, 1, 2, 3].map((index) => (
          <span key={index} className="h-3 rounded-sm border bg-card" />
        ))}
      </span>
      <span className="grid flex-1 grid-cols-3 gap-0.5">
        <span className="col-span-2 rounded-sm border bg-card" />
        <span className="rounded-sm border bg-card" />
      </span>
    </span>
  )
}

const PICTURES: Record<HomeLayout, () => React.JSX.Element> = {
  brief: Brief,
  timeline: Timeline,
  launcher: Launcher,
  branches: Branches,
  classic: Classic,
}

/** A small picture of a Home layout, drawn with the real tokens. Decorative: the choice around it names it. */
export function HomeLayoutThumb({ layout, className }: { layout: HomeLayout; className?: string }) {
  const Picture = PICTURES[layout]
  return (
    <span aria-hidden className={cn('block h-full overflow-hidden rounded-md border bg-background p-1.5', className)}>
      <Picture />
    </span>
  )
}
