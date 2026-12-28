/**
 * The power grid as the backend's `PowerGrid` expands it: every sphere with every cylinder, ends included, whichever
 * way round, in quarter steps; a cylinder of 0.00 means none and needs no axis. Whole units, never floats.
 */
import { exact, FIELDS, formatDiopter, onStep, toUnits, type OpticalField } from '@/lib/optical'

import type { GridBody } from './api'

export const MAX_NEW = 1000

export const GRID_FIELDS = ['sph_from', 'sph_to', 'cyl_from', 'cyl_to', 'axis', 'add', 'bc', 'dia'] as const
export type GridField = (typeof GRID_FIELDS)[number]
/** The dialog's fields as typed. */
export type GridSpec = Record<GridField, string>
export type GridErrors = Partial<Record<GridField, 'required' | 'invalid'>>

export const emptyGrid = (): GridSpec => Object.fromEntries(GRID_FIELDS.map((name) => [name, ''])) as GridSpec

export const opticalOf = (name: GridField): OpticalField =>
  name.startsWith('sph') ? 'sph' : name.startsWith('cyl') ? 'cyl' : (name as 'axis' | 'add' | 'bc' | 'dia')

/** A typed value in units of the field's last place, or null when it is not on the step and in the range. */
function units(name: GridField, typed: string): number | null {
  const field = opticalOf(name)
  if (!onStep(field, typed)) return null
  const { places, min, max } = FIELDS[field]
  const value = toUnits(exact(field, typed)!, places)!
  return value >= toUnits(min, places)! && value <= toUnits(max, places)! ? value : null
}

/** How many quarter steps from one end to the other, both counted; null until both are good values. */
function steps(spec: GridSpec, from: GridField, to: GridField): number | null {
  const a = units(from, spec[from])
  const b = units(to, spec[to])
  return a === null || b === null ? null : Math.abs(a - b) / toUnits(FIELDS.sph.step, 2)! + 1
}

/** How many powers the grid makes, or null while its ends do not say. */
export function gridCount(spec: GridSpec): number | null {
  const spheres = steps(spec, 'sph_from', 'sph_to')
  const noCylinder = spec.cyl_from.trim() === '' && spec.cyl_to.trim() === ''
  const cylinders = noCylinder ? 1 : steps(spec, 'cyl_from', 'cyl_to')
  return spheres === null || cylinders === null ? null : spheres * cylinders
}

/** A non-zero cylinder at either end: the lenses with one need an axis. */
export const needsAxis = (spec: GridSpec) =>
  [units('cyl_from', spec.cyl_from), units('cyl_to', spec.cyl_to)].some((end) => end !== null && end !== 0)

/** What stops the grid from being added, per field. */
export function gridErrors(spec: GridSpec, contact: boolean): GridErrors {
  const errors: GridErrors = {}
  const cylinder = spec.cyl_from.trim() !== '' || spec.cyl_to.trim() !== ''
  const required: GridField[] = ['sph_from', 'sph_to']
  if (cylinder) required.push('cyl_from', 'cyl_to')
  if (needsAxis(spec)) required.push('axis')
  for (const name of GRID_FIELDS) {
    if (!contact && (name === 'bc' || name === 'dia')) continue
    if (spec[name].trim() === '') {
      if (required.includes(name)) errors[name] = 'required'
    } else if (units(name, spec[name]) === null) errors[name] = 'invalid'
  }
  return errors
}

/** The request's `grid`: given values only, written to their places. */
export function gridBody(spec: GridSpec, contact: boolean): GridBody {
  const body: GridBody = {}
  for (const name of GRID_FIELDS) {
    if (!contact && (name === 'bc' || name === 'dia')) continue
    const value = exact(opticalOf(name), spec[name])
    if (value !== null) body[name] = value
  }
  return body
}

/** The grid in a line, in the optical abbreviations: "SPH −1.00 … +1.00 · CYL 0.00 … −0.50 · AXIS 180". */
export function gridSummary(spec: GridSpec, contact: boolean): string {
  const body = gridBody(spec, contact)
  // No cylinder is "0.00", not the plano of a sphere.
  const cylinder = (value: string) => (toUnits(value, 2) === 0 ? value : formatDiopter(value))
  const parts = [
    `SPH ${formatDiopter(body.sph_from ?? '')} … ${formatDiopter(body.sph_to ?? '')}`,
    body.cyl_from && body.cyl_to && `CYL ${cylinder(body.cyl_from)} … ${cylinder(body.cyl_to)}`,
    body.axis && `AXIS ${body.axis}`,
    body.add && `ADD ${formatDiopter(body.add)}`,
    body.bc && `BC ${body.bc}`,
    body.dia && `DIA ${body.dia}`,
  ]
  return parts.filter(Boolean).join(' · ')
}
