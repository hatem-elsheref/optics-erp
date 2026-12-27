import { CircleAlertIcon } from 'lucide-react'
import { useId, type ReactNode } from 'react'

import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/** Spread onto the control, so the label, hint and error are announced with it. */
export type ControlProps = { id: string; 'aria-describedby': string | undefined; 'aria-invalid': boolean }

type FieldProps = {
  label: ReactNode
  hint?: ReactNode
  /** Already translated: a zod message or one set by `applyServerErrors`. */
  error?: string
  /** Shows a quiet "required" mark after the label. */
  required?: boolean
  className?: string
  children: (control: ControlProps) => ReactNode
}

/** The one form row of the app: label above a control, then its hint and error. */
export function Field({ label, hint, error, required, className, children }: FieldProps) {
  const id = useId()
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ')

  return (
    <div data-slot="field" className={cn('flex flex-col gap-1.5', className)}>
      {/* The mark is drawn by CSS, so it is not part of the label's name. */}
      <Label htmlFor={id} className={cn(required && "after:text-destructive after:content-['*']")}>
        {label}
      </Label>
      {children({ id, 'aria-describedby': describedBy || undefined, 'aria-invalid': Boolean(error) })}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="flex items-start gap-1.5 text-xs font-semibold text-destructive">
          <CircleAlertIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  )
}
