import { useEffect, useState, type FormEventHandler, type ReactNode } from 'react'

import { DiscardDialog } from '@/components/DiscardDialog'

import { Button } from '@/components/ui/button'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

type Props = {
  title: ReactNode
  description?: ReactNode
  /** Leading mark in the header (an icon tile). */
  icon?: ReactNode
  onClose: () => void
  /** A save on its way: Escape and the overlay do not close (the errors that come back would be lost). */
  busy?: boolean
  /** Where the focus goes back to. */
  returnFocus: (() => HTMLElement | null) | HTMLElement | null
  onSubmit?: FormEventHandler<HTMLFormElement>
  /** Sticky at the bottom: cancel, then the primary action. */
  footer?: ReactNode
  /** Wider for forms with checklists. */
  wide?: boolean
  /** Something was changed and not saved: closing asks first, and leaving the page warns. */
  dirty?: boolean
  children: ReactNode
}

/**
 * A long form in a panel on the inline-end edge: header, a body that scrolls, and the actions always in reach.
 * Mounted only while open, so every opening starts from what it is given.
 */
export function FormSheet({
  title,
  description,
  icon,
  onClose,
  busy,
  returnFocus,
  onSubmit,
  footer,
  wide,
  dirty,
  children,
}: Props) {
  const [asking, setAsking] = useState(false)
  useLeaveWarning(Boolean(dirty))
  const requestClose = () => {
    if (busy) return
    if (dirty) setAsking(true)
    else onClose()
  }

  return (
    <Sheet open onOpenChange={(open) => !open && requestClose()}>
      <SheetContent
        side="end"
        showClose
        className={cn('gap-0', wide ? 'w-[min(38rem,calc(100vw-1rem))]' : 'w-[min(32rem,calc(100vw-1rem))]')}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          const target = typeof returnFocus === 'function' ? returnFocus() : returnFocus
          target?.focus()
        }}
        {...(description ? {} : { 'aria-describedby': undefined })}
      >
        <header className="flex items-start gap-3 border-b px-6 pt-5 pb-4 pe-14">
          {icon}
          <div className="min-w-0">
            <SheetTitle className="text-lg">{title}</SheetTitle>
            {description && <SheetDescription className="mt-0.5">{description}</SheetDescription>}
          </div>
        </header>
        <form noValidate onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-5">{children}</div>
          {footer && (
            <footer className="flex items-center justify-end gap-2 border-t bg-card/60 px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
              {footer}
            </footer>
          )}
        </form>
        {asking && <DiscardDialog onKeep={() => setAsking(false)} onDiscard={onClose} />}
      </SheetContent>
    </Sheet>
  )
}

/** The form's cancel button: closes through the same guard as Escape and the ×. */
export function FormSheetCancel({ children }: { children: ReactNode }) {
  return (
    <SheetClose asChild>
      <Button variant="outline">{children}</Button>
    </SheetClose>
  )
}

/** The browser's own "leave site?" while there is unsaved work. */
function useLeaveWarning(active: boolean) {
  useEffect(() => {
    if (!active) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [active])
}

/** A titled group inside a long form (identity, access, permissions). */
export function FormSection({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h3 className="text-sm font-bold">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  )
}
