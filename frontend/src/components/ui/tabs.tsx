import { motion } from 'motion/react'
import { Tabs as TabsPrimitive } from 'radix-ui'
import { createContext, use, useId, useState, type ComponentProps } from 'react'

import { layoutTransition } from '@/lib/motion'
import { cn } from '@/lib/utils'

const TabsState = createContext<{ value: string | undefined; id: string }>({ value: undefined, id: '' })

/** Radix tabs that know their active tab, so the underline can glide to it. */
export function Tabs({ value, defaultValue, onValueChange, ...props }: ComponentProps<typeof TabsPrimitive.Root>) {
  const [own, setOwn] = useState(defaultValue)
  const id = useId()
  const current = value ?? own
  return (
    <TabsState value={{ value: current, id }}>
      <TabsPrimitive.Root
        value={current}
        onValueChange={(next) => {
          setOwn(next)
          onValueChange?.(next)
        }}
        {...props}
      />
    </TabsState>
  )
}

/** An underlined row of tabs; arrow keys move between them (mirrored in RTL by Radix's `dir`). */
export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List className={cn('flex items-center gap-1 border-b', className)} {...props} />
}

export function TabsTrigger({ className, children, value, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  const state = use(TabsState)
  return (
    <TabsPrimitive.Trigger
      value={value}
      className={cn(
        'relative -mb-px inline-flex h-10 items-center gap-2 px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground',
        'data-[state=active]:text-foreground',
        ' [&_svg]:size-4',
        className,
      )}
      {...props}
    >
      {children}
      {state.value === value && (
        <motion.span
          aria-hidden
          layoutId={`tab-line-${state.id}`}
          transition={layoutTransition}
          className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-primary"
        />
      )}
    </TabsPrimitive.Trigger>
  )
}

export function TabsContent({ className, ...props }: ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content className={cn('outline-none', className)} {...props} />
}
