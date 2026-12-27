import { RadioGroup } from 'radix-ui'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export type SegmentedOption<T extends string> = { value: T; label: ReactNode; disabled?: boolean }

type SegmentedProps<T extends string> = {
  value: T
  onChange: (value: T) => void
  options: readonly SegmentedOption<T>[]
  /** Named for screen readers. */
  label: string
  disabled?: boolean
  className?: string
}

/** Two to five mutually exclusive choices in a row; arrow keys move between them. Use Select beyond that. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  disabled,
  className,
}: SegmentedProps<T>) {
  return (
    <RadioGroup.Root
      value={value}
      onValueChange={(next) => onChange(next as T)}
      aria-label={label}
      disabled={disabled}
      className={cn('inline-flex gap-0.5 rounded-lg border bg-muted p-0.5', className)}
    >
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-md px-3.5 text-sm font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground [&_svg]:size-4',
            'data-[state=checked]:bg-card data-[state=checked]:text-foreground data-[state=checked]:shadow-sm data-[state=checked]:shadow-black/20 data-[state=checked]:ring-1 data-[state=checked]:ring-border',
            'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50',
          )}
        >
          {option.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}
