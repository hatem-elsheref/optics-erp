import type { CSSProperties } from 'react'

import type { SideLook, SideMode } from '@/lib/appearance'
import { cn } from '@/lib/utils'

type Props = {
  look: SideLook
  mode?: SideMode
  /** `mini-dark` / `mini-light` paint the picture in that theme whatever the page is in (index.css). */
  scheme?: 'dark' | 'light'
  /** The theme colour to show instead of the current one. */
  accent?: { primary: string; deep: string }
  className?: string
}

/**
 * A tiny app window drawn with the real tokens and the real `.side` look, so a choice card shows what you get.
 * Decorative: the card around it carries the name.
 */
export function MiniApp({ look, mode = 'normal', scheme, accent, className }: Props) {
  const rail = mode !== 'normal'
  const style = accent ? ({ '--primary': accent.primary, '--brand-deep': accent.deep } as CSSProperties) : undefined
  return (
    <span
      style={style}
      className={cn(
        'relative flex h-full overflow-hidden rounded-md border bg-background',
        scheme && `mini-${scheme}`,
        className,
      )}
    >
      <Side look={look} rail={rail} />
      {mode === 'hover' && (
        <span className="absolute inset-y-0 start-0 z-10 flex w-[46%] shadow-[var(--shadow-pop)]">
          <Side look={look} rail={false} className="w-full" />
        </span>
      )}
      <span className="flex flex-1 flex-col gap-1.5 p-2">
        <span className="h-1.5 w-1/2 rounded-sm bg-foreground/30" />
        <span className="h-5 rounded bg-card ring-1 ring-border" />
        <span className="h-2 w-1/3 rounded-sm bg-primary" />
      </span>
    </span>
  )
}

function Side({ look, rail, className }: { look: SideLook; rail: boolean; className?: string }) {
  return (
    <span
      data-look={look}
      className={cn(
        'side flex shrink-0 flex-col gap-1 border-e border-(--side-hair) p-1.5',
        rail ? 'w-5 items-center' : 'w-[38%]',
        className,
      )}
    >
      <span className="mb-0.5 size-2.5 shrink-0 rounded-sm bg-(--side-mark)" />
      <span className={cn('flex h-2 items-center rounded-sm bg-(--side-active)', rail ? 'w-2.5' : 'w-full')}>
        <span className="ms-0.5 h-1 w-1 rounded-full bg-(--side-active-ink)" />
      </span>
      {[0, 1, 2].map((i) => (
        <span key={i} className={cn('h-1.5 rounded-sm bg-(--side-muted) opacity-40', rail ? 'w-2.5' : 'w-3/4')} />
      ))}
    </span>
  )
}
