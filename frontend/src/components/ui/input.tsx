import type { LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'

import { controlClass } from '@/components/ui/control'
import { cn } from '@/lib/utils'

type InputProps = ComponentProps<'input'> & {
  /** A leading icon (phone, user, lock, search…), on the start side. Decorative: the label names the field. */
  icon?: LucideIcon
}

/** A text field. Always give it a translated `placeholder` that shows what goes in (an example or a hint). */
export function Input({ className, type = 'text', icon: Icon, ...props }: InputProps) {
  const input = (
    <input data-slot="input" type={type} className={cn(controlClass, Icon && 'ps-9.5', className)} {...props} />
  )
  if (!Icon) return input
  return (
    // A left-to-right field (phone, username) keeps its icon on its own start side, with the padding.
    <div data-slot="input-wrap" dir={props.dir} className="relative w-full">
      <Icon
        aria-hidden
        strokeWidth={1.9}
        className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      {input}
    </div>
  )
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(controlClass, 'h-auto min-h-20 py-2.5 leading-6', className)}
      {...props}
    />
  )
}
