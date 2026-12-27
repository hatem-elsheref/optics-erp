import { motion } from 'motion/react'
import { RadioGroup } from 'radix-ui'
import { useId, type ReactNode } from 'react'

import { layoutTransition } from '@/lib/motion'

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
  const id = useId()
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
            'relative inline-flex h-8 items-center gap-1.5 rounded-md px-3.5 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground [&_svg]:size-4',
            'data-[state=checked]:text-foreground',
            ' disabled:cursor-not-allowed disabled:opacity-50',
          )}
        >
          {/* The chosen pill glides to the new choice. */}
          {option.value === value && (
            <motion.span
              aria-hidden
              layoutId={`segment-${id}`}
              transition={layoutTransition}
              className="absolute inset-0 rounded-md bg-card shadow-sm ring-1 shadow-black/20 ring-border"
            />
          )}
          <span className="relative inline-flex items-center gap-1.5">{option.label}</span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}
