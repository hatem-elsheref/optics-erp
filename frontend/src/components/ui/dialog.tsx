import { XIcon } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { ignoreDropdownPanel, keepOpenForPanel } from '@/lib/dropdown'
import { cn } from '@/lib/utils'

/** Radix's dialog root; a close asked while a dropdown panel is open closes the panel only (`keepOpenForPanel`). */
export function Dialog({ onOpenChange, ...props }: ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root onOpenChange={keepOpenForPanel(onOpenChange)} {...props} />
}
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close
export const DialogPortal = DialogPrimitive.Portal

export function DialogOverlay({ className, ...props }: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        'fixed inset-0 z-50 bg-black/60 light:bg-[#101828]/40',
        'data-[state=open]:animate-[overlay-in_160ms_ease-out] data-[state=closed]:animate-[overlay-out_120ms_ease-in]',
        className,
      )}
      {...props}
    />
  )
}

type ContentProps = ComponentProps<typeof DialogPrimitive.Content> & {
  /** Leave out the close button in the corner (a palette closes with Escape). */
  hideClose?: boolean
}

/** Centred with `inset-0 m-auto`, which needs no left/right and so no mirroring. */
export function DialogContent({
  className,
  children,
  hideClose,
  onInteractOutside,
  onEscapeKeyDown,
  ...props
}: ContentProps) {
  const { t } = useTranslation()
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        onInteractOutside={(event) => {
          ignoreDropdownPanel(event)
          onInteractOutside?.(event)
        }}
        onEscapeKeyDown={onEscapeKeyDown}
        className={cn(
          'fixed inset-0 z-50 m-auto flex h-fit max-h-[min(90dvh,48rem)] w-[calc(100%-2rem)] max-w-lg flex-col gap-5 overflow-y-auto overscroll-contain',
          'rounded-2xl border bg-popover p-6 text-popover-foreground shadow-[var(--shadow-dialog)] outline-none',
          'data-[state=open]:animate-[dialog-in_200ms_cubic-bezier(0.22,1,0.36,1)] data-[state=closed]:animate-[dialog-out_120ms_ease-in]',
          className,
        )}
        {...props}
      >
        {children}
        {!hideClose && (
          <DialogPrimitive.Close className="absolute end-4 top-4 grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground">
            <XIcon className="size-4" />
            <span className="sr-only">{t('common.close')}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

export function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-1 pe-8 text-start', className)} {...props} />
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('mt-1 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)} {...props} />
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn('text-lg font-bold tracking-tight', className)} {...props} />
}

export function DialogDescription({ className, ...props }: ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description className={cn('text-sm text-muted-foreground', className)} {...props} />
}
