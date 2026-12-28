/** Between the form's text and the API: the exact body to send, the form a saved one fills, and where errors go. */
import { ApiError } from '@/api/http'
import { cairoToday } from '@/lib/time'

import type { Line, LineInput, Prescription, PrescriptionInput } from './api'
import { canonical, exact, normalize, type OpticalField } from './optical'
import {
  emptyLine,
  EYES,
  isGiven,
  KINDS,
  LINE_VALUES,
  PURPOSES,
  type LineForm,
  type PrescriptionFormValues,
} from './schema'

const OPTICAL = new Set<string>(['sph', 'cyl', 'add', 'prism', 'pd', 'height', 'bc', 'dia'])

/** A new prescription's form: in-shop for someone who examines (themselves as examiner when they may be named). */
export function blankValues(source: PrescriptionFormValues['source']): PrescriptionFormValues {
  return {
    source,
    examiner_id: '',
    doctor_name: '',
    clinic_name: '',
    issued_on: '',
    examined_on: cairoToday(),
    purpose: ['distance'],
    pd_mode: 'bino',
    pd_binocular: '',
    spectacle: { od: emptyLine(), os: emptyLine() },
    contact: { od: emptyLine(), os: emptyLine() },
    recall_months: '12',
    notes: '',
  }
}

function lineForm(line: Line | undefined): LineForm {
  const form = emptyLine()
  if (!line) return form
  for (const key of Object.keys(form) as (keyof LineForm)[]) {
    const value = line[key]
    if (value === null || value === undefined) continue
    form[key] = OPTICAL.has(key) ? normalize(key as OpticalField, String(value)) : String(value)
  }
  return form
}

/** A correction starts from the original, exactly as it was saved. */
export function valuesFrom(original: Prescription): PrescriptionFormValues {
  const find = (kind: Line['kind'], eye: Line['eye']) =>
    lineForm(original.lines.find((line) => line.kind === kind && line.eye === eye))
  return {
    source: original.source,
    examiner_id: original.examiner?.id ?? '',
    doctor_name: original.doctor_name ?? '',
    clinic_name: original.clinic_name ?? '',
    issued_on: original.issued_on ?? '',
    examined_on: original.examined_on,
    purpose: [...original.purpose],
    pd_mode: original.lines.some((line) => line.pd !== null) ? 'mono' : 'bino',
    pd_binocular: original.pd_binocular ?? '',
    spectacle: { od: find('spectacle', 'od'), os: find('spectacle', 'os') },
    contact: { od: find('contact', 'od'), os: find('contact', 'os') },
    recall_months: String(original.recall_months),
    notes: original.notes ?? '',
  }
}

/**
 * The body to send, and for each sent line the form path it came from (`lines.1` → `spectacle.os`). Only the chosen
 * source's fields go; a value not typed is left out; optical values are exact text without a plus.
 */
export function toPayload(
  values: PrescriptionFormValues,
  attachmentIds: string[],
): { input: PrescriptionInput; paths: string[] } {
  const lines: LineInput[] = []
  const paths: string[] = []
  for (const kind of KINDS) {
    for (const eye of EYES) {
      if (!isGiven(values, kind, eye)) continue
      const line: LineInput = { eye, kind }
      for (const key of LINE_VALUES[kind]) {
        if (key === 'pd' && values.pd_mode !== 'mono') continue
        const typed = values[kind][eye][key]
        // Optical values are written to their places here too, not only when the field is left (Enter saves in place).
        const value = key === 'axis' || OPTICAL.has(key) ? exact(key as OpticalField, typed) : canonical(typed)
        if (value === null) continue
        if (key === 'axis') line.axis = Number(value)
        else line[key] = value
      }
      lines.push(line)
      paths.push(`${kind}.${eye}`)
    }
  }
  const source =
    values.source === 'in_shop'
      ? { source: 'in_shop' as const, examiner_id: values.examiner_id, examined_on: values.examined_on || null }
      : {
          source: 'external' as const,
          doctor_name: values.doctor_name.trim(),
          clinic_name: values.clinic_name.trim() || null,
          issued_on: values.issued_on || null,
          // The server takes the issue date when there is one, else today.
          examined_on: values.issued_on ? null : values.examined_on || null,
        }
  return {
    input: {
      ...source,
      purpose: PURPOSES.filter((purpose) => values.purpose.includes(purpose)),
      recall_months: values.recall_months.trim() === '' ? null : Number(values.recall_months),
      pd_binocular: values.pd_mode === 'bino' ? exact('pd_binocular', values.pd_binocular) : null,
      notes: values.notes.trim() || null,
      lines,
      attachment_ids: attachmentIds,
    },
    paths,
  }
}

/** The same refusal with `lines.<i>.<field>` keys moved onto the form's fields, so `applyServerErrors` finds them. */
export function onFormPaths(error: unknown, paths: string[]): unknown {
  if (!(error instanceof ApiError)) return error
  const errors = Object.fromEntries(
    Object.entries(error.errors).map(([key, entries]) => {
      const match = /^lines\.(\d+)(\..+)?$/.exec(key)
      const path = match ? paths[Number(match[1])] : undefined
      if (path) return [`${path}${match![2] ?? '.sph'}`, entries]
      return [/^purpose\.\d+$/.test(key) ? 'purpose' : key, entries]
    }),
  )
  // `message` is the Error's own field, not an enumerable one, so it is passed on by name.
  return new ApiError(error.status, error.message, errors, error.retryAfter)
}
