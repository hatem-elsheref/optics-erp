import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

type TableProps = ComponentProps<'table'> & {
  /** Classes of the box around the table: give it a max height (`max-h-[60dvh]`) to make the header stick. */
  boxClassName?: string
}

/** A table in a card: hairline border, quiet header, rows that light on hover. A wide table scrolls inside its box. */
export function Table({ className, boxClassName, ...props }: TableProps) {
  return (
    <div data-slot="table-box" className={cn('relative w-full overflow-auto rounded-xl border bg-card', boxClassName)}>
      <table className={cn('w-full caption-bottom border-collapse text-sm', className)} {...props} />
    </div>
  )
}

export function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  return (
    <thead
      className={cn('sticky top-0 z-10 bg-muted [&_tr]:border-b [&_tr]:hover:bg-transparent', className)}
      {...props}
    />
  )
}

export function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />
}

export function TableFooter({ className, ...props }: ComponentProps<'tfoot'>) {
  return <tfoot className={cn('border-t bg-muted/40 font-semibold', className)} {...props} />
}

export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return (
    <tr
      className={cn(
        'border-b transition-colors duration-100 hover:bg-muted/50 focus-visible:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 data-[state=selected]:bg-primary/8',
        className,
      )}
      {...props}
    />
  )
}

type CellProps = { /** Figures: end-aligned and tabular, so the digits line up. */ numeric?: boolean }

export function TableHead({ className, numeric, ...props }: ComponentProps<'th'> & CellProps) {
  return (
    <th
      scope="col"
      className={cn(
        'h-(--head-h) px-4 text-start align-middle text-xs font-semibold whitespace-nowrap text-muted-foreground',
        numeric && 'text-end',
        className,
      )}
      {...props}
    />
  )
}

export function TableCell({ className, numeric, ...props }: ComponentProps<'td'> & CellProps) {
  return (
    <td
      className={cn('h-(--row-h) px-4 py-1.5 align-middle', numeric && 'text-end tabular-nums', className)}
      {...props}
    />
  )
}

export function TableCaption({ className, ...props }: ComponentProps<'caption'>) {
  return <caption className={cn('py-3 text-sm text-muted-foreground', className)} {...props} />
}
