import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

/** The look of every text control (input, textarea, select trigger), so a form reads as one. */
export const controlClass = cn(
  'h-10 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-sm text-foreground shadow-xs shadow-black/5',
  'transition-[border-color,box-shadow] duration-150 outline-none placeholder:text-muted-foreground/70',
  'hover:border-muted-foreground/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none',
  'disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 read-only:bg-muted/60',
  'aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/20',
  // Codes and Latin text are typed left to right, but in an Arabic form they sit on the same side as every field.
  '[[dir=rtl]_&[dir=ltr]]:text-right',
)

export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return <input data-slot="input" type={type} className={cn(controlClass, className)} {...props} />
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={cn(controlClass, 'h-auto min-h-20 py-2 leading-6', className)} {...props} />
}
