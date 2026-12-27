import { colourOf, initialsOf } from '@/lib/initials'
import { cn } from '@/lib/utils'

type AvatarProps = {
  name: string
  /** `primary` (teal) is for the person signed in; `neutral` gives others a soft colour of their own. */
  tone?: 'primary' | 'neutral'
  className?: string
}

export function Avatar({ name, tone = 'primary', className }: AvatarProps) {
  const initials = initialsOf(name)
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-8 shrink-0 place-items-center rounded-full font-bold',
        initials.length > 1 ? 'text-[0.75rem] tracking-tight' : 'text-sm',
        tone === 'primary' ? 'bg-primary/15 text-primary' : colourOf(name),
        className,
      )}
    >
      {initials}
    </span>
  )
}
