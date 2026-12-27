import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

/**
 * Placeholders in the shape of what is on its way, so the page does not jump when the data lands. A sweep of
 * light runs across them (mirrored in RTL); with reduced motion they stand still. Each wrapper is one polite status
 * region that reads its label once, never the blocks.
 */
export function Skeleton({ className, width }: { className?: string; width?: string }) {
  return (
    <span
      aria-hidden
      className={cn('skeleton block h-4 rounded-md', className)}
      style={width ? { width } : undefined}
    />
  )
}

function Region({ label, className, children }: { label?: string; className?: string; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <output aria-busy="true" aria-live="polite" className={cn('block', className)}>
      <span className="sr-only">{label ?? t('common.loading')}</span>
      {children}
    </output>
  )
}

/** Widths vary by row and column so a block reads as text, not as a pattern. */
const WIDTHS = [72, 58, 84, 66, 78, 52, 90, 62]
const pick = (row: number, col: number, shift = 0) => `${WIDTHS[(row * 3 + col * 5 + shift) % WIDTHS.length]}%`

/** A table's loading state, sized like `Table` so nothing moves when the rows arrive. */
export function TableSkeleton({ columns = 4, rows = 6, label }: { columns?: number; rows?: number; label?: string }) {
  return (
    <Region label={label} className="overflow-hidden rounded-xl border bg-card">
      <div className="flex h-11 items-center gap-6 border-b bg-muted px-4">
        {Array.from({ length: columns }, (_, c) => (
          <Skeleton key={c} className="h-2.5 flex-1 opacity-70" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex h-12 items-center gap-6 border-b px-4 last:border-0">
          {Array.from({ length: columns }, (_, c) => (
            <div key={c} className="flex-1">
              <Skeleton className="h-3" width={pick(r, c)} />
            </div>
          ))}
        </div>
      ))}
    </Region>
  )
}

/** Tiles in a row (KPIs): a label, a figure, a context line. */
export function CardSkeleton({ count = 4, label, className }: { count?: number; label?: string; className?: string }) {
  return (
    <Region label={label} className={cn('grid gap-4 sm:grid-cols-2 xl:grid-cols-4', className)}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
          <Skeleton className="h-3" width={pick(i, 1)} />
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-2.5" width={pick(i, 2)} />
        </div>
      ))}
    </Region>
  )
}

/** Plain stacked rows: a form or a log, where the rows are the content. */
export function RowsSkeleton({
  rows = 4,
  rowClass = 'h-12',
  label,
}: {
  rows?: number
  rowClass?: string
  label?: string
}) {
  return (
    <Region label={label} className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={cn('w-full rounded-lg', rowClass)} />
      ))}
    </Region>
  )
}
