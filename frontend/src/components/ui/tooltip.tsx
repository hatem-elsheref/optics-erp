import { Tooltip as TooltipPrimitive } from 'radix-ui'
import type { ComponentProps, ReactNode } from 'react'

import { cn } from '@/lib/utils'

export const TooltipProvider = TooltipPrimitive.Provider
export const Tooltip = TooltipPrimitive.Root
export const TooltipTrigger = TooltipPrimitive.Trigger

export function TooltipContent({
  className,
  sideOffset = 6,
  ...props
}: ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={cn(
          'z-50 rounded-md border bg-popover px-2.5 py-1 text-xs font-semibold text-popover-foreground shadow-[var(--shadow-pop)]',
          'data-[state=delayed-open]:animate-[pop-in_120ms_ease-out] data-[state=instant-open]:animate-[pop-in_80ms_ease-out]',
          className,
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  )
}

/** A hint on hover and keyboard focus. With `disabled` the child renders alone (a label already shows the text). */
export function Hint({
  label,
  side,
  disabled,
  children,
}: {
  label: ReactNode
  side?: ComponentProps<typeof TooltipPrimitive.Content>['side']
  disabled?: boolean
  children: ReactNode
}) {
  if (disabled) return children
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  )
}
