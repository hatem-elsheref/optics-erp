import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type EmptyStateProps = {
  icon?: LucideIcon
  title: ReactNode
  description?: ReactNode
  /** The way forward: usually the screen's primary action. */
  action?: ReactNode
  /** `danger` for a failure (with a retry as the action). */
  tone?: 'neutral' | 'danger'
  /** Without the dashed frame, inside a card or a popover. */
  bare?: boolean
  className?: string
}

/** What a list says when it has nothing, or could not load: an icon, one line, a hint and the way forward. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  tone = 'neutral',
  bare,
  className,
}: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        'flex flex-col items-center justify-center gap-1 px-6 py-12 text-center',
        !bare && 'rounded-2xl border border-dashed bg-card/40',
        className,
      )}
    >
      {Icon && (
        <span
          className={cn(
            'mb-3 grid size-11 place-items-center rounded-xl border',
            tone === 'danger'
              ? 'border-destructive/30 bg-destructive/10 text-destructive'
              : 'bg-muted text-muted-foreground',
          )}
        >
          <Icon aria-hidden className="size-5" strokeWidth={1.75} />
        </span>
      )}
      <p className="text-base font-bold" role={tone === 'danger' ? 'alert' : undefined}>
        {title}
      </p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}
