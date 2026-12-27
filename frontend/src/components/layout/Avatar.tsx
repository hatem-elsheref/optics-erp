import { cn } from '@/lib/utils'

type AvatarProps = {
  name: string
  /** `primary` (teal) is for the person signed in; others are neutral, so teal keeps meaning "you" / "live". */
  tone?: 'primary' | 'neutral'
  className?: string
}

/** The first letter of a name in a circle. */
export function Avatar({ name, tone = 'primary', className }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold',
        tone === 'primary' ? 'bg-primary/15 text-primary' : 'bg-muted text-foreground/80 ring-1 ring-border',
        className,
      )}
    >
      {Array.from(name.trim())[0] ?? '?'}
    </span>
  )
}
