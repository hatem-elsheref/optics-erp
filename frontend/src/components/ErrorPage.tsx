import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type Props = {
  /** The status as a big quiet figure (404, 403, 500); none for offline. */
  code?: string
  icon: LucideIcon
  title: string
  description: string
  /** The ways forward: the first is the primary one. */
  actions?: ReactNode
  className?: string
}

/** A page that could not be shown, said plainly with a way on; it sits in the shell, so the menu still works. */
export function ErrorPage({ code, icon: Icon, title, description, actions, className }: Props) {
  return (
    <section
      aria-labelledby="error-title"
      className={cn('mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-16 text-center sm:py-24', className)}
    >
      <span className="relative grid place-items-center">
        {code && (
          <span
            aria-hidden
            className="pointer-events-none text-[5.5rem] leading-none font-extrabold tracking-tight text-muted-foreground/12 tabular-nums select-none sm:text-[7rem]"
          >
            {code}
          </span>
        )}
        <span
          className={cn(
            'grid size-12 place-items-center rounded-2xl border bg-card text-muted-foreground shadow-[var(--shadow-pop)]',
            code && 'absolute',
          )}
        >
          <Icon aria-hidden className="size-5" strokeWidth={1.75} />
        </span>
      </span>
      <div className="flex flex-col gap-1.5">
        <h1 id="error-title" className="text-xl font-bold sm:text-2xl">
          {title}
        </h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {actions && <div className="mt-2 flex flex-wrap items-center justify-center gap-2">{actions}</div>}
    </section>
  )
}
