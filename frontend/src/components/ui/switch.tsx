import { CheckIcon } from 'lucide-react'
import { Switch as SwitchPrimitive } from 'radix-ui'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

/** Off: a grey thumb at the start of a recessed track. On: a white thumb with a check, on the accent. */
export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'group peer relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 ease-out',
        'border-muted-foreground/35 bg-muted shadow-[inset_0_1px_2px_rgb(0_0_0/0.25)] hover:border-muted-foreground/60',
        'data-[state=checked]:border-transparent data-[state=checked]:bg-primary',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        'disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          'pointer-events-none absolute start-0.5 top-1/2 grid size-[1.125rem] -translate-y-1/2 place-items-center rounded-full',
          'bg-muted-foreground shadow-sm shadow-black/30 transition-[translate,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
          'data-[state=checked]:translate-x-5 data-[state=checked]:bg-white rtl:data-[state=checked]:-translate-x-5',
        )}
      >
        <CheckIcon
          aria-hidden
          strokeWidth={3}
          className="size-3 text-primary opacity-0 transition-opacity group-data-[state=checked]:opacity-100 light:text-primary"
        />
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  )
}
