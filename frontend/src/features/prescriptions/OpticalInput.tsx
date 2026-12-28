import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { useId, type KeyboardEvent } from 'react'
import { useController, useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

import { DeltaHint } from './DeltaHint'
import { FIELDS, fromUnits, normalize, onStep, step, toUnits, type OpticalField } from './optical'
import type { PrescriptionFormValues } from './schema'

type Props = {
  /** The form path, e.g. `spectacle.od.sph`. */
  name: string
  field: OpticalField
  /** The accessible name ("SPH — Right eye (OD)"); the grid's header says it to the eye. */
  label: string
  /** The baseline's value, or undefined with nothing to compare. */
  previous?: string | null
  className?: string
}

/**
 * `value` one step up or down, kept inside the field's range, written as the field shows it. A value that is not a
 * number on the step ("-2.3") is left as it is, for the person to fix, not rounded somewhere they did not mean.
 */
function stepped(field: OpticalField, value: string, dir: 1 | -1): string {
  const spec = FIELDS[field]
  if (value.trim() !== '' && !onStep(field, value)) return value
  const next = step(normalize(field, value) || value, dir, Number(spec.step))
  const units = toUnits(next, spec.places) ?? 0
  const min = toUnits(spec.min, spec.places)!
  const max = toUnits(spec.max, spec.places)!
  return normalize(field, fromUnits(Math.min(max, Math.max(min, units)), spec.places))
}

/**
 * One optical value. The keyboard comes first: type "-2.25" (written to the field's places on leaving it), ↑/↓ step,
 * and + / − step once a value is there and nothing is selected (so a sign can still be typed first or over a selection).
 * The small ± buttons step with the pointer and are not in the Tab order, which stays row by row.
 */
export function OpticalInput({ name, field, label, previous, className }: Props) {
  const { t, i18n } = useTranslation()
  const { control } = useFormContext<PrescriptionFormValues>()
  const { field: input, fieldState } = useController({ control, name: name as 'notes' })
  const id = useId()
  const value = input.value
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const hasHint = previous !== undefined && (previous !== null || value.trim() !== '')
  const describedBy = [hasHint ? hintId : null, fieldState.error ? errorId : null].filter(Boolean).join(' ')

  const move = (dir: 1 | -1) => input.onChange(stepped(field, value, dir))

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const target = event.currentTarget
    const collapsed = target.selectionStart === target.selectionEnd
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      move(event.key === 'ArrowUp' ? 1 : -1)
    } else if ((event.key === '+' || event.key === '-') && value.trim() !== '' && collapsed) {
      event.preventDefault()
      move(event.key === '+' ? 1 : -1)
    }
  }

  const stepButton = (dir: 1 | -1) => (
    <button
      type="button"
      tabIndex={-1}
      aria-label={t(dir === 1 ? 'prescriptions.form.stepUp' : 'prescriptions.form.stepDown', { label })}
      // Keeps the focus (and the caret) in the field.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => move(dir)}
      className="grid h-1/2 w-5 place-items-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-3"
    >
      {dir === 1 ? <ChevronUpIcon aria-hidden /> : <ChevronDownIcon aria-hidden />}
    </button>
  )

  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <div dir="ltr" className="group relative">
        <Input
          placeholder={t(`prescriptions.placeholders.${field}`)}
          ref={input.ref}
          name={input.name}
          value={value}
          onChange={input.onChange}
          onBlur={() => {
            input.onChange(normalize(field, value))
            input.onBlur()
          }}
          onKeyDown={onKeyDown}
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          aria-label={label}
          aria-invalid={Boolean(fieldState.error)}
          aria-describedby={describedBy || undefined}
          className="ps-2 pe-6 text-center text-[0.95rem] font-bold tabular-nums"
        />
        <div className="absolute inset-y-0.5 end-0.5 flex flex-col opacity-60 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          {stepButton(1)}
          {stepButton(-1)}
        </div>
      </div>
      <DeltaHint id={hintId} field={field} previous={previous} current={value} />
      {fieldState.error?.message && (
        <p id={errorId} dir={i18n.dir()} className="text-xs font-medium text-destructive">
          {fieldState.error.message}
        </p>
      )}
    </div>
  )
}
