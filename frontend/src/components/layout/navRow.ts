import { cn } from '@/lib/utils'

/** The look every top-level menu row shares: a link, a group's header, a rail icon. */
export const navRow = cn(
  'group relative flex h-(--nav-h) w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150',
  'text-(--side-muted) hover:bg-(--side-hover) hover:text-(--side-ink)',
)
