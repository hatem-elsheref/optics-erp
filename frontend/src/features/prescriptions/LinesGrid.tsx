import { CopyIcon } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import type { Line } from './api'
import { OpticalInput } from './OpticalInput'
import type { OpticalField } from './optical'
import { PlainCell } from './PlainCell'
import { EYES, type Eye, type Kind, type LineForm, type PrescriptionFormValues } from './schema'

export type Column = keyof LineForm

/** A titled set of columns: the power first, then what is measured less often. */
export type Group = { title: string; columns: Column[] }

type Props = {
  kind: Kind
  groups: Group[]
  /** The baseline's lines (latest prescription, or the original being corrected); empty when there is none. */
  baseline: Line[] | null
}

const PLAIN: Column[] = ['prism_base', 'va', 'brand']

/** The baseline's value of a column as text (AXIS is a number), null when it was not given. */
const valueOf = (line: Line | undefined, column: Column): string | null => {
  const value = line?.[column as keyof Line]
  return value === null || value === undefined ? null : String(value)
}

/** "OD" big, "Right" small: the code labs read, and the word the counter reads. */
function EyeLabel({ eye }: { eye: Eye }) {
  const { t, i18n } = useTranslation()
  return (
    <span aria-hidden className="flex items-baseline gap-1.5 @xl:flex-col @xl:items-start @xl:gap-0">
      <span className="text-sm font-extrabold tracking-wide">{eye.toUpperCase()}</span>
      <span dir={i18n.dir()} className="text-xs text-muted-foreground">
        {t(`prescriptions.eyesWord.${eye}`)}
      </span>
    </span>
  )
}

/** Copies one group's right-eye values to the left eye: most people's eyes share the ADD, the BC, the DIA. */
function SameAsRight({ kind, group }: { kind: Kind; group: Group }) {
  const { t, i18n } = useTranslation()
  const { setValue, getValues } = useFormContext<PrescriptionFormValues>()
  const od = useWatch<PrescriptionFormValues>({ name: `${kind}.od` }) as LineForm | undefined
  const any = group.columns.some((column) => (od?.[column] ?? '').trim() !== '')
  if (!any) return null
  const copy = () => {
    for (const column of group.columns) {
      const value = getValues(`${kind}.od.${column}`)
      setValue(`${kind}.os.${column}`, value, { shouldDirty: true, shouldValidate: true })
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      dir={i18n.dir()}
      aria-label={t('prescriptions.form.copyOdLabel', { group: group.title })}
      className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-xs whitespace-nowrap font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:bg-primary/10 [&_svg]:size-3"
    >
      <CopyIcon aria-hidden />
      {t('prescriptions.form.copyOd')}
    </button>
  )
}

function Cell({
  kind,
  eye,
  column,
  line,
  baseline,
}: {
  kind: Kind
  eye: Eye
  column: Column
  line?: Line
  baseline: Line[] | null
}) {
  const { t, i18n } = useTranslation()
  const value = t(`prescriptions.values.${column}`)
  const label = t('prescriptions.form.cell', { value, eye: t(`prescriptions.eyes.${eye}`) })
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span aria-hidden dir={i18n.dir()} className="text-xs font-medium text-muted-foreground @xl:hidden">
        {value}
      </span>
      {PLAIN.includes(column) ? (
        <PlainCell kind={kind} eye={eye} column={column as 'prism_base' | 'va' | 'brand'} label={label} />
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
}

/**
 * One group, both eyes. Wide enough (the card, not the screen): a small table, a header then a row per eye, so Tab
 * runs along the row. Narrower: each eye is a block of labelled fields that wrap, so nothing ever scrolls sideways.
 */
function GroupGrid({ kind, group, baseline }: { kind: Kind; group: Group; baseline: Line[] | null }) {
  const { t, i18n } = useTranslation()
  const style = {
    '--cols': `6rem repeat(${group.columns.length}, minmax(5.75rem, 8.5rem))`,
  } as CSSProperties

  return (
    <fieldset className="flex min-w-0 flex-col gap-2" style={style}>
      <legend dir={i18n.dir()} className="mb-2 w-full text-xs font-bold text-foreground">
        {group.title}
      </legend>
      <div
        aria-hidden
        className="hidden gap-2 text-xs font-medium text-muted-foreground @xl:grid @xl:[grid-template-columns:var(--cols)]"
      >
        <span />
        {group.columns.map((column) => (
          <span key={column} className="text-center">
            {t(`prescriptions.values.${column}`)}
          </span>
        ))}
      </div>
      {EYES.map((eye) => {
        const line = baseline?.find((item) => item.kind === kind && item.eye === eye)
        return (
          <fieldset
            key={eye}
            className="grid grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))] items-start gap-x-2 gap-y-3 rounded-xl bg-muted/40 p-3 @xl:[grid-template-columns:var(--cols)] @xl:gap-y-0 @xl:rounded-none @xl:bg-transparent @xl:p-0"
          >
            <legend className="sr-only">{t(`prescriptions.eyes.${eye}`)}</legend>
            <div className="col-span-full flex min-h-(--control-h) items-center justify-between gap-2 @xl:col-span-1 @xl:flex-col @xl:items-start @xl:justify-center @xl:gap-1">
              <EyeLabel eye={eye} />
              {eye === 'os' && <SameAsRight kind={kind} group={group} />}
            </div>
            {group.columns.map((column) => (
              <Cell key={column} kind={kind} eye={eye} column={column} line={line} baseline={baseline} />
            ))}
          </fieldset>
        )
      })}
    </fieldset>
  )
}

/** Both eyes of one kind, OD then OS, left to right in every language as paper prescriptions and labs write them. */
export function EyeGrid({ kind, groups, baseline }: Props) {
  return (
    <div dir="ltr" className="@container flex flex-col gap-6">
      {groups.map((group) => (
        <GroupGrid key={group.title} kind={kind} group={group} baseline={baseline} />
      ))}
    </div>
  )
}

/** Glasses: the power (SPH CYL AXIS ADD), then prism and base, VA, PD per eye (when chosen) and height. */
export function LinesGrid({ baseline }: { baseline: Line[] | null }) {
  const { t } = useTranslation()
  const mode = useWatch<PrescriptionFormValues, 'pd_mode'>({ name: 'pd_mode' })
  const groups: Group[] = [
    { title: t('prescriptions.form.groupPower'), columns: ['sph', 'cyl', 'axis', 'add'] },
    {
      title: t('prescriptions.form.groupFitting'),
      columns: ['prism', 'prism_base', 'va', ...(mode === 'mono' ? (['pd'] as const) : []), 'height'],
    },
  ]
  return <EyeGrid kind="spectacle" groups={groups} baseline={baseline} />
}
