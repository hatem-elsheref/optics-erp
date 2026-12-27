import { cn } from '@/lib/utils'

/** The look of every text control (input, textarea, select trigger), so a form reads as one. */
export const controlClass = cn(
  'h-(--control-h) w-full min-w-0 rounded-lg border border-input bg-(--field) px-3 text-sm text-foreground',
  'transition-[border-color,box-shadow] duration-150 outline-none placeholder:text-muted-foreground/70',
  'hover:border-muted-foreground/40 focus-visible:border-ring focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-ring/15',
  'disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 read-only:bg-muted/60',
  'aria-invalid:border-destructive aria-invalid:focus-visible:border-destructive aria-invalid:focus-visible:ring-destructive/15',
  // Codes and Latin text are typed left to right, but in an Arabic form they sit on the same side as every field.
  '[[dir=rtl]_&[dir=ltr]]:text-right',
)

/** The panel of a select and of any menu that looks like one. */
export const panelClass =
  'z-50 overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-[var(--shadow-pop)] data-[state=open]:animate-[pop-in_140ms_cubic-bezier(0.22,1,0.36,1)] data-[state=closed]:animate-[pop-out_90ms_ease-in]'
