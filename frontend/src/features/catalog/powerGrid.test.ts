import { describe, expect, it } from 'vitest'

import { emptyGrid, gridBody, gridCount, gridErrors, gridSummary, needsAxis } from './powerGrid'

const spec = (over: Partial<ReturnType<typeof emptyGrid>> = {}) => ({ ...emptyGrid(), ...over })

describe('the power grid, by the backend’s rules', () => {
  it('counts every sphere with every cylinder, ends included, whichever way round', () => {
    expect(gridCount(spec({ sph_from: '-1', sph_to: '+1', cyl_from: '0', cyl_to: '-0.50' }))).toBe(27)
    expect(gridCount(spec({ sph_from: '1.00', sph_to: '-1.00', cyl_from: '-0.50', cyl_to: '0' }))).toBe(27)
    expect(gridCount(spec({ sph_from: '-1', sph_to: '+1' }))).toBe(9)
    expect(gridCount(spec({ sph_from: '٠', sph_to: '0.00' }))).toBe(1)
  })

  it('counts past the limit too', () => {
    expect(gridCount(spec({ sph_from: '-15.50', sph_to: '15.50', cyl_from: '0', cyl_to: '-1.75' }))).toBe(1000)
    expect(gridCount(spec({ sph_from: '-17.75', sph_to: '17.75', cyl_from: '0', cyl_to: '-1.50' }))).toBe(1001)
  })

  it('counts nothing until the ends are numbers on the step, in range, both cylinders or neither', () => {
    for (const over of [
      { sph_from: '-1' },
      { sph_from: '-1.10', sph_to: '1' },
      { sph_from: '-31', sph_to: '1' },
      { sph_from: '-1', sph_to: '1', cyl_from: '0' },
      { sph_from: '-1', sph_to: '1', cyl_from: '0', cyl_to: '-11' },
    ]) {
      expect(gridCount(spec(over))).toBeNull()
    }
  })

  it('needs an axis only with a cylinder other than zero', () => {
    const base = { sph_from: '0', sph_to: '0' }
    expect(needsAxis(spec({ ...base, cyl_from: '0', cyl_to: '0.00' }))).toBe(false)
    expect(needsAxis(spec({ ...base, cyl_from: '0', cyl_to: '-0.25' }))).toBe(true)
    expect(gridErrors(spec({ ...base, cyl_from: '0', cyl_to: '-0.25' }), false)).toEqual({ axis: 'required' })
    expect(gridErrors(spec({ ...base, cyl_from: '0', cyl_to: '-0.25', axis: '181' }), false)).toEqual({
      axis: 'invalid',
    })
  })

  it('sends the values with the field’s places, only those given, bc and dia for contact lenses', () => {
    const typed = spec({ sph_from: '-1', sph_to: '+1', add: '2', bc: '8.6', dia: '14.2' })
    expect(gridBody(typed, true)).toEqual({
      sph_from: '-1.00',
      sph_to: '1.00',
      add: '2.00',
      bc: '8.60',
      dia: '14.2',
    })
    expect(gridBody(typed, false)).toEqual({ sph_from: '-1.00', sph_to: '1.00', add: '2.00' })
  })

  it('sums up as ranges, in optical abbreviations with a real minus', () => {
    const typed = spec({ sph_from: '0', sph_to: '-2', add: '2', bc: '8.6', dia: '14.2' })
    expect(gridSummary(typed, true)).toBe('SPH PL … −2.00 · ADD +2.00 · BC 8.60 · DIA 14.2')
    expect(gridSummary(typed, false)).toBe('SPH PL … −2.00 · ADD +2.00')
  })
})
