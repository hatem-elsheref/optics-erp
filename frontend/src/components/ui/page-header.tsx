import type { ReactNode, Ref } from 'react'

import { cn } from '@/lib/utils'

type PageHeaderProps = {
  title: ReactNode
  description?: ReactNode
  /** Buttons on the end side; the primary action goes last. */
  actions?: ReactNode
  className?: string
  /** For a screen that sends the focus to its title (after deleting the row that had it). */
  titleRef?: Ref<HTMLHeadingElement>
}

/** The top of every screen: its title (the page's one h1), a line about it, and its actions. */
export function PageHeader({ title, description, actions, className, titleRef }: PageHeaderProps) {
  return (
    <div data-slot="page-header" className={cn('flex flex-wrap items-end justify-between gap-x-6 gap-y-3', className)}>
      <div className="min-w-0">
        <h1
          ref={titleRef}
          tabIndex={titleRef ? -1 : undefined}
          className="text-2xl font-extrabold tracking-tight outline-none sm:text-3xl"
        >
          {title}
        </h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
