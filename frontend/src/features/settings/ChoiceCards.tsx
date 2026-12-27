import { CheckIcon } from 'lucide-react'
import { RadioGroup } from 'radix-ui'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export type Choice<T extends string> = { value: T; label: string; hint?: string; preview: ReactNode }

type Props<T extends string> = {
  label: string
  value: T
  onChange: (value: T) => void
  choices: readonly Choice<T>[]
  className?: string
}

/**
 * Exclusive choices as cards with a picture of the result. A radio group: Tab reaches the chosen card, the arrow keys
 * move and choose, and every choice applies at once.
 */
export function ChoiceCards<T extends string>({ label, value, onChange, choices, className }: Props<T>) {
  return (
    <RadioGroup.Root
      aria-label={label}
      value={value}
      onValueChange={(next) => onChange(next as T)}
      className={cn('grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4', className)}
    >
      {choices.map((choice) => (
        <RadioGroup.Item
          key={choice.value}
          value={choice.value}
          aria-label={choice.label}
          className={cn(
            'group overflow-hidden rounded-xl border bg-card text-start transition-[border-color,box-shadow] duration-150',
            'hover:border-muted-foreground/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
            'data-[state=checked]:border-primary data-[state=checked]:ring-1 data-[state=checked]:ring-primary',
          )}
        >
          <span aria-hidden className="block h-20 bg-muted/50 p-2">
            {choice.preview}
          </span>
          <span className="flex items-start gap-2 border-t px-3 py-2.5">
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-semibold">{choice.label}</span>
              {choice.hint && <span className="mt-0.5 block text-xs text-muted-foreground">{choice.hint}</span>}
            </span>
            <span
              aria-hidden
              className="mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full border border-input group-data-[state=checked]:border-primary group-data-[state=checked]:bg-primary group-data-[state=checked]:text-primary-foreground"
            >
              <CheckIcon className="hidden size-3 group-data-[state=checked]:block" strokeWidth={3} />
            </span>
          </span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}
