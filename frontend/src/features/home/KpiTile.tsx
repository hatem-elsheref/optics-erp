import type { LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { appear } from '@/lib/motion'
import { cn } from '@/lib/utils'

type KpiTileProps = {
  label: string
  icon: LucideIcon
  value: number
  /** The plan's limit: shows "of max" and a usage bar. */
  max?: number
  hint: string
  /** Warning colour on the figure, the icon and the bar, with a badge saying why. */
  warning?: string
  /** The screen behind the figure; without it the tile is not a link. */
  to?: string
}

/** Used share of a limit, at or above which the tile turns to warning. */
export const NEAR_LIMIT = 0.9

function Meter({ value, max, warning }: { value: number; max: number; warning: boolean }) {
  const share = max > 0 ? Math.min(1, value / max) : 1
  return (
    // The figure above says it in words; the bar is for the eye.
    <span aria-hidden className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <span
        className={cn('h-full rounded-full transition-[width] duration-500', warning ? 'bg-warning' : 'bg-primary')}
        style={{ width: `${share * 100}%` }}
      />
    </span>
  )
}

/** One figure the system really holds, with its context line, linking to the screen it comes from. */
export function KpiTile({ label, icon: Icon, value, max, hint, warning, to }: KpiTileProps) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 text-sm font-medium text-muted-foreground">{label}</span>
        <span
          className={cn(
            'hidden size-9 shrink-0 place-items-center rounded-xl transition-colors sm:grid',
            warning ? 'bg-warning/12 text-warning' : 'bg-muted text-muted-foreground group-hover:text-foreground',
          )}
        >
          <Icon aria-hidden className="size-[18px]" strokeWidth={1.9} />
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <p className="flex items-baseline gap-1.5 tabular-nums">
          <motion.span
            key={value}
            {...appear}
            className={cn('text-2xl leading-none font-extrabold tracking-tight sm:text-3xl', warning && 'text-warning')}
          >
            {value}
          </motion.span>
          {max !== undefined && <span className="text-base font-medium text-muted-foreground">/ {max}</span>}
        </p>
        <div className="flex min-h-6 flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
          <span className="line-clamp-2 text-xs text-muted-foreground">{hint}</span>
          {warning && (
            <Badge tone="warning" dot>
              {warning}
            </Badge>
          )}
        </div>
      </div>
      {max !== undefined && <Meter value={value} max={max} warning={Boolean(warning)} />}
    </>
  )
  const frame = 'group flex flex-col gap-3 rounded-2xl border bg-card p-4 sm:gap-4 sm:p-5'
  if (!to) return <div className={frame}>{body}</div>
  return (
    <Link
      to={to}
      className={cn(
        frame,
        'outline-none transition-colors duration-150 hover:border-muted-foreground/35 hover:bg-muted/25',
      )}
    >
      {body}
    </Link>
  )
}
