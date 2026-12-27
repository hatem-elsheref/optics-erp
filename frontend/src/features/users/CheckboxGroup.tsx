import { useId, type ReactNode, type Ref } from 'react'

import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'

type Props = {
  legend: ReactNode
  options: { value: string; label: ReactNode }[]
  value: string[]
  onChange: (value: string[]) => void
  hint?: ReactNode
  /** Already translated. */
  error?: string
  /** Takes the focus when the group is refused. */
  ref: Ref<HTMLFieldSetElement>
}

/** A list to tick. What is chosen but not offered stays chosen. */
export function CheckboxGroup({ legend, options, value, onChange, hint, error, ref }: Props) {
  const id = useId()
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ')

  return (
    <fieldset
      ref={ref}
      tabIndex={-1}
      aria-describedby={describedBy || undefined}
      className="flex flex-col gap-2 outline-none"
    >
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card/50">
        {options.map((option) => (
          <div key={option.value} className="flex min-h-10 items-center gap-2.5 px-3 py-2">
            <Checkbox
              id={`${id}-${option.value}`}
              checked={value.includes(option.value)}
              onCheckedChange={(checked) =>
                onChange(checked === true ? [...value, option.value] : value.filter((held) => held !== option.value))
              }
            />
            <Label htmlFor={`${id}-${option.value}`} className="flex-1 font-normal">
              {option.label}
            </Label>
          </div>
        ))}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs font-semibold text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}
