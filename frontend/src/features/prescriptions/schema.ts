/**
 * The prescription form and the client's copy of the server's rules (spec §7.4, StorePrescriptionRequest): ranges and
 * steps per value, AXIS iff CYL, base iff prism, SPH on every line given, ADD on glasses only for near work and on
 * contact lenses only for the contact purpose (multifocal lenses), both monocular PDs or neither, a line of each kind the purposes ask for and none they do not. The server stays the authority.
 */
import type { TFunction } from 'i18next'
import { z } from 'zod'

import { exact, FIELDS, normalize, toUnits, type OpticalField } from './optical'

export const PURPOSES = ['distance', 'near', 'intermediate', 'progressive', 'contact'] as const
export type Purpose = (typeof PURPOSES)[number]
export const PRISM_BASES = ['in', 'out', 'up', 'down'] as const
export const EYES = ['od', 'os'] as const
export type Eye = (typeof EYES)[number]
export const KINDS = ['spectacle', 'contact'] as const
export type Kind = (typeof KINDS)[number]

/** One eye of one kind as typed: every value is text, '' when not given. */
export type LineForm = {
  sph: string
  cyl: string
  axis: string
  add: string
  prism: string
  prism_base: string
  va: string
  pd: string
  height: string
  bc: string
  dia: string
  brand: string
}

export const emptyLine = (): LineForm => ({
  sph: '',
  cyl: '',
  axis: '',
  add: '',
  prism: '',
  prism_base: '',
  va: '',
  pd: '',
  height: '',
  bc: '',
  dia: '',
  brand: '',
})

export type PrescriptionFormValues = {
  source: 'in_shop' | 'external'
  examiner_id: string
  doctor_name: string
  clinic_name: string
  issued_on: string
  examined_on: string
  purpose: Purpose[]
  /** Which PD is typed: one per eye (on the lines) or one binocular (on the prescription). Not sent. */
  pd_mode: 'mono' | 'bino'
  pd_binocular: string
  spectacle: Record<Eye, LineForm>
  contact: Record<Eye, LineForm>
  recall_months: string
  notes: string
}

/** The values each kind of line has on the form. */
export const LINE_VALUES: Record<Kind, (keyof LineForm)[]> = {
  spectacle: ['sph', 'cyl', 'axis', 'add', 'prism', 'prism_base', 'va', 'pd', 'height'],
  contact: ['sph', 'cyl', 'axis', 'add', 'bc', 'dia', 'brand'],
}

const SPECTACLE_PURPOSES: Purpose[] = ['distance', 'near', 'intermediate', 'progressive']
/** The purposes that allow an ADD on each kind of line. */
const ADD_PURPOSES: Record<Kind, Purpose[]> = {
  spectacle: ['near', 'intermediate', 'progressive'],
  contact: ['contact'],
}

/** A line is given when any of its kind's values is typed (the PD only in monocular mode). */
export function isGiven(values: PrescriptionFormValues, kind: Kind, eye: Eye): boolean {
  const line = values[kind][eye]
  return LINE_VALUES[kind].some((key) => (key !== 'pd' || values.pd_mode === 'mono') && line[key].trim() !== '')
}

const line = z.object({
  sph: z.string(),
  cyl: z.string(),
  axis: z.string(),
  add: z.string(),
  prism: z.string(),
  prism_base: z.string(),
  va: z.string(),
  pd: z.string(),
  height: z.string(),
  bc: z.string(),
  dia: z.string(),
  brand: z.string(),
})

/** The message for a value outside its field's rules, or null when it is fine (or empty). */
export function opticalIssue(t: TFunction, field: OpticalField, text: string): string | null {
  // Checked as it will be sent, so "٢٫٢٥", "−1" and "pl" pass whether or not the field was left.
  const value = exact(field, text)
  if (value === null) return null
  const spec = FIELDS[field]
  if (!/^-?\d+(\.\d+)?$/.test(value)) return t('errors.numeric')
  if (field === 'axis' && value.includes('.') && !/\.0+$/.test(value)) return t('errors.integer')
  // Compared at the finer of the field's and the text's places, so "2.333" is off the step, not unreadable.
  const places = Math.max(spec.places, value.split('.')[1]?.length ?? 0)
  const units = toUnits(value, places)!
  if (units < toUnits(spec.min, places)! || units > toUnits(spec.max, places)!) {
    return t('errors.between', { min: normalize(field, spec.min), max: normalize(field, spec.max) })
  }
  if (units % toUnits(spec.step, places)! !== 0) return t('errors.multiple_of', { value: spec.step })
  return null
}

export function prescriptionSchema(t: TFunction) {
  return z
    .object({
      source: z.enum(['in_shop', 'external']),
      examiner_id: z.string(),
      doctor_name: z.string().max(120, t('errors.max', { max: 120 })),
      clinic_name: z.string().max(120, t('errors.max', { max: 120 })),
      issued_on: z.string(),
      examined_on: z.string(),
      purpose: z.array(z.enum(PURPOSES)).min(1, t('errors.required')),
      pd_mode: z.enum(['mono', 'bino']),
      pd_binocular: z.string(),
      spectacle: z.object({ od: line, os: line }),
      contact: z.object({ od: line, os: line }),
      recall_months: z
        .string()
        .refine((text) => text.trim() === '' || /^\d+$/.test(text.trim()), t('errors.integer'))
        .refine((text) => text.trim() === '' || (Number(text) >= 1 && Number(text) <= 60), {
          message: t('errors.between', { min: 1, max: 60 }),
        }),
      notes: z.string().max(2000, t('errors.max', { max: 2000 })),
    })
    .superRefine((values, ctx) => {
      const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: path.split('.'), message })
      if (values.source === 'in_shop' && values.examiner_id === '') issue('examiner_id', t('errors.required'))
      if (values.source === 'external' && values.doctor_name.trim() === '') issue('doctor_name', t('errors.required'))
      if (values.pd_mode === 'bino') {
        const message = opticalIssue(t, 'pd_binocular', values.pd_binocular)
        if (message) issue('pd_binocular', message)
      }
      checkLines(t, values, issue)
    })
}

function checkLines(t: TFunction, values: PrescriptionFormValues, issue: (path: string, message: string) => void) {
  const purposes = values.purpose
  const wants: Record<Kind, boolean> = {
    spectacle: purposes.some((purpose) => SPECTACLE_PURPOSES.includes(purpose)),
    contact: purposes.includes('contact'),
  }
  for (const kind of KINDS) {
    const given = EYES.filter((eye) => isGiven(values, kind, eye))
    if (wants[kind] && given.length === 0) issue(`${kind}.od.sph`, t(`errors.${kind}_line_required`))
    for (const eye of given) {
      const at = `${kind}.${eye}`
      const lineValues = values[kind][eye]
      if (purposes.length > 0 && !wants[kind]) issue(`${at}.sph`, t('errors.line_kind_mismatch'))
      if (lineValues.sph.trim() === '') issue(`${at}.sph`, t('errors.required'))
      for (const field of ['sph', 'cyl', 'axis', 'add', 'prism', 'height', 'bc', 'dia'] as const) {
        if (!LINE_VALUES[kind].includes(field)) continue
        const message = opticalIssue(t, field, lineValues[field])
        if (message) issue(`${at}.${field}`, message)
      }
      if (kind === 'spectacle' && values.pd_mode === 'mono') {
        const message = opticalIssue(t, 'pd', lineValues.pd)
        if (message) issue(`${at}.pd`, message)
      }
      const cyl = exact('cyl', lineValues.cyl)
      if (cyl !== null && toUnits(cyl, 2) === 0) issue(`${at}.cyl`, t('errors.not_zero'))
      if (cyl !== null && lineValues.axis.trim() === '') issue(`${at}.axis`, t('errors.required'))
      if (cyl === null && lineValues.axis.trim() !== '') issue(`${at}.axis`, t('errors.prohibited'))
      if (kind === 'spectacle') {
        if (lineValues.prism.trim() !== '' && lineValues.prism_base === '')
          issue(`${at}.prism_base`, t('errors.required'))
        if (lineValues.prism.trim() === '' && lineValues.prism_base !== '') issue(`${at}.prism`, t('errors.required'))
        if (lineValues.va.length > 10) issue(`${at}.va`, t('errors.max', { max: 10 }))
      }
      if (kind === 'contact' && lineValues.brand.length > 80) issue(`${at}.brand`, t('errors.max', { max: 80 }))
      if (lineValues.add.trim() !== '' && !purposes.some((purpose) => ADD_PURPOSES[kind].includes(purpose)))
        issue(`${at}.add`, t('errors.add_not_allowed'))
    }
  }
  if (values.pd_mode === 'mono') {
    const withPd = EYES.filter((eye) => values.spectacle[eye].pd.trim() !== '')
    if (withPd.length === 1) issue(`spectacle.${withPd[0] === 'od' ? 'os' : 'od'}.pd`, t('errors.pd_incomplete'))
  }
}
