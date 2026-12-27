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
    <input
      data-slot="input"
      data-icon={Icon ? '' : undefined}
      type={type}
      className={cn(controlClass, Icon && 'ps-9.5', className)}
      {...props}
    />
  )
  if (!Icon) return input
  return (
    // The icon follows the page: on the start side of every field, even one typed left to right (a phone, a
    // username). Its padding then follows the page too (index.css), while the text itself stays left to right.
    <div data-slot="input-wrap" className="relative w-full">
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
