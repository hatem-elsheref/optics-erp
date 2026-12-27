import { GlassesIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

/**
 * Placeholder mark until the product has a logo: glasses on a teal tile. Inside the sidebar the tile and glyph
 * follow the sidebar look (--side-mark, --side-mark-ink); elsewhere the primary colours.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-[10px] bg-[var(--side-mark,var(--primary))] text-[var(--side-mark-ink,var(--primary-foreground))]',
        'shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]',
        className,
      )}
    >
      <GlassesIcon className="size-[58%]" strokeWidth={2.25} />
    </span>
  )
}
