import type { CSSProperties } from 'react'
import { Controller, useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'

import type { Line } from './api'
import { OpticalInput } from './OpticalInput'
import type { OpticalField } from './optical'
import { EYES, PRISM_BASES, type Eye, type Kind, type LineForm, type PrescriptionFormValues } from './schema'

type Column = keyof LineForm

type Props = {
  kind: Kind
  columns: Column[]
  /** The baseline's lines (latest prescription, or the original being corrected); empty when there is none. */
  baseline: Line[] | null
}

/** The baseline's value of a column as text (AXIS is a number), null when it was not given. */
const valueOf = (line: Line | undefined, column: Column): string | null => {
  const value = line?.[column as keyof Line]
  return value === null || value === undefined ? null : String(value)
}

/** A text value of a line (VA, brand) or the prism base: kept on the form, not stepped. */
function PlainCell({ kind, eye, column, label }: { kind: Kind; eye: Eye; column: Column; label: string }) {
  const { t, i18n } = useTranslation()
  const { control, register, getFieldState, formState } = useFormContext<PrescriptionFormValues>()
  const name = `${kind}.${eye}.${column}` as const
  const error = getFieldState(name, formState).error?.message
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {column === 'prism_base' ? (
        <Controller
          control={control}
          name={name}
          render={({ field }) => (
            <Select
              ref={field.ref}
              value={field.value}
              onChange={field.onChange}
              aria-label={label}
              aria-invalid={Boolean(error)}
              placeholder={t('prescriptions.placeholders.base')}
              options={[
                { value: '', label: '—' },
                ...PRISM_BASES.map((base) => ({ value: base, label: t(`prescriptions.bases.${base}`) })),
              ]}
            />
          )}
        />
      ) : (
        <Input
          {...register(name)}
          dir="ltr"
          aria-label={label}
          aria-invalid={Boolean(error)}
          maxLength={column === 'va' ? 10 : 80}
          className="text-center"
          placeholder={t(`prescriptions.placeholders.${column === 'va' ? 'va' : 'brand'}`)}
        />
      )}
      {error && (
        <p dir={i18n.dir()} className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

/**
 * Both eyes of one kind, OD then OS, a column per value. From md: one row per eye under a header, so Tab runs along
 * the row; below: each eye is a block of labelled fields (the phone stacks OD then OS).
 */
export function EyeGrid({ kind, columns, baseline }: Props) {
  const { t, i18n } = useTranslation()
  const dir = i18n.dir()
  const template = { gridTemplateColumns: `6.5rem repeat(${columns.length}, minmax(4.75rem, 1fr))` }
  const short = (column: Column) => t(`prescriptions.values.${column}`)

  return (
    // Left to right in every language, as paper prescriptions and labs write them (OD first, SPH CYL AXIS …).
    <div dir="ltr" className="flex flex-col gap-3 md:gap-2">
      <div aria-hidden className="hidden gap-2 px-1 text-xs font-medium text-muted-foreground md:grid" style={template}>
        <span />
        {columns.map((column) => (
          <span key={column} className="text-center">
            {short(column)}
          </span>
        ))}
      </div>
      {EYES.map((eye) => {
        const eyeLabel = t(`prescriptions.eyes.${eye}`)
        const line = baseline?.find((item) => item.kind === kind && item.eye === eye)
        return (
          <fieldset
            key={eye}
            className="grid grid-cols-2 items-start gap-x-2 gap-y-3 rounded-xl border p-3 sm:grid-cols-3 md:rounded-none md:border-0 md:p-1 md:[grid-template-columns:var(--cols)]"
            style={{ '--cols': template.gridTemplateColumns } as CSSProperties}
          >
            <legend className="sr-only">{eyeLabel}</legend>
            <span
              aria-hidden
              dir={dir}
              className="col-span-full flex h-(--control-h) items-center text-sm font-bold md:col-span-1"
            >
              {eyeLabel}
            </span>
            {columns.map((column) => {
              const label = t('prescriptions.form.cell', { value: short(column), eye: eyeLabel })
              return (
                <div key={column} className="flex min-w-0 flex-col gap-1">
                  <span aria-hidden dir={dir} className="text-xs font-medium text-muted-foreground md:hidden">
                    {short(column)}
                  </span>
                  {column === 'prism_base' || column === 'va' || column === 'brand' ? (
                    <PlainCell kind={kind} eye={eye} column={column} label={label} />
                  ) : (
                    <OpticalInput
                      name={`${kind}.${eye}.${column}`}
                      field={column as OpticalField}
                      label={label}
                      previous={baseline === null ? undefined : valueOf(line, column)}
                    />
                  )}
                </div>
              )
            })}
          </fieldset>
        )
      })}
    </div>
  )
}

/** Glasses: SPH CYL AXIS ADD, prism and base, VA, PD per eye (when chosen) and height. */
export function LinesGrid({ baseline }: { baseline: Line[] | null }) {
  const mode = useWatch<PrescriptionFormValues, 'pd_mode'>({ name: 'pd_mode' })
  const columns: Column[] = [
    'sph',
    'cyl',
    'axis',
    'add',
    'prism',
    'prism_base',
    'va',
    ...(mode === 'mono' ? (['pd'] as const) : []),
    'height',
  ]
  return <EyeGrid kind="spectacle" columns={columns} baseline={baseline} />
}
