import { XIcon } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { DialogOverlay } from '@/components/ui/dialog'
import { ignoreDropdownPanel, keepOpenForPanel } from '@/lib/dropdown'
import { cn } from '@/lib/utils'

/** Radix's dialog root as a sheet; a close asked while a dropdown panel is open closes the panel only. */
export function Sheet({ onOpenChange, ...props }: ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root onOpenChange={keepOpenForPanel(onOpenChange)} {...props} />
}
export const SheetTrigger = DialogPrimitive.Trigger
export const SheetClose = DialogPrimitive.Close

type Side = 'start' | 'end' | 'bottom'

// "start" is the right edge in Arabic and the left edge in English. The slide distance is a CSS variable, so one
// keyframe (sheet-in in index.css) serves both directions.
const sideClasses: Record<Side, string> = {
  start: 'inset-y-0 start-0 w-[min(20rem,calc(100vw-2.5rem))] border-e [--sheet-x:100%] ltr:[--sheet-x:-100%]',
  end: 'inset-y-0 end-0 w-[min(26rem,calc(100vw-2.5rem))] border-s [--sheet-x:-100%] ltr:[--sheet-x:100%]',
  bottom:
    'inset-x-0 bottom-0 mx-auto max-h-[86dvh] max-w-lg rounded-t-3xl border border-b-0 pb-[env(safe-area-inset-bottom)] [--sheet-y:100%]',
}

type SheetContentProps = ComponentProps<typeof DialogPrimitive.Content> & {
  side?: Side
  /** A close button in the corner. Off where the sheet draws its own (the sidebar). */
  showClose?: boolean
}

/** A panel that slides in from an edge: the phone menu, the "more" sheet, details beside a list. */
export function SheetContent({
  side = 'start',
  showClose = false,
  className,
  children,
  onInteractOutside,
  onEscapeKeyDown,
  ...props
}: SheetContentProps) {
  const { t } = useTranslation()
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="sheet-content"
        onInteractOutside={(event) => {
          ignoreDropdownPanel(event)
          onInteractOutside?.(event)
        }}
        onEscapeKeyDown={onEscapeKeyDown}
        className={cn(
          'fixed z-50 flex flex-col bg-popover text-popover-foreground shadow-[var(--shadow-dialog)] outline-none',
          'data-[state=open]:animate-[sheet-in_260ms_cubic-bezier(0.22,1,0.36,1)] data-[state=closed]:animate-[sheet-out_180ms_ease-in]',
          sideClasses[side],
          className,
        )}
        {...props}
      >
        {children}
        {showClose && (
          <DialogPrimitive.Close className="absolute end-3 top-3 grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            <XIcon className="size-4" aria-hidden />
            <span className="sr-only">{t('common.close')}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

export function SheetTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn('text-base font-bold', className)} {...props} />
}

export function SheetDescription({ className, ...props }: ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description className={cn('text-sm text-muted-foreground', className)} {...props} />
}
