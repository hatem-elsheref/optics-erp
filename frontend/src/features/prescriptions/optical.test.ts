import { describe, expect, it } from 'vitest'

import i18n from '@/i18n'

import {
  addMonths,
  ageOn,
  canonical,
  delta,
  displayValue,
  formatChange,
  formatDiopter,
  normalize,
  step,
  transpose,
} from './optical'
import { emptyLine, prescriptionSchema, type PrescriptionFormValues } from './schema'

describe('formatDiopter', () => {
  it('signs every power with a real minus, and calls zero plano', () => {
    expect(formatDiopter('1.50')).toBe('+1.50')
    expect(formatDiopter('-2.25')).toBe('\u22122.25')
    expect(formatDiopter('0.00')).toBe('PL')
    expect(formatDiopter('-0.00')).toBe('PL')
  })

  it('leaves a value not given empty, never a dash that prints like a minus', () => {
    expect(formatDiopter(null)).toBe('')
    expect(formatDiopter('')).toBe('')
    expect(displayValue('sph', null)).toBe('')
    expect(displayValue('axis', null)).toBe('')
    expect(displayValue('pd_binocular', null)).toBe('')
  })
})

describe('ageOn', () => {
  it('counts whole years up to the day, birthdays on the day itself', () => {
    expect(ageOn('1985-11-03', '2026-11-02')).toBe(40)
    expect(ageOn('1985-11-02', '2026-11-02')).toBe(41)
    expect(ageOn('2000-02-29', '2025-02-28')).toBe(24)
    expect(ageOn('2000-02-29', '2025-03-01')).toBe(25)
  })
})

describe('formatChange', () => {
  it('signs a change and keeps zero as a number', () => {
    expect(formatChange('0.25')).toBe('+0.25')
    expect(formatChange('-1.00')).toBe('\u22121.00')
    expect(formatChange('0.00')).toBe('0.00')
  })
})

describe('step', () => {
  it('moves by the step in exact decimals, across zero', () => {
    expect(step('-0.25', 1, 0.25)).toBe('0.00')
    expect(step('0.00', 1, 0.25)).toBe('0.25')
    expect(step('0.25', -1, 0.25)).toBe('0.00')
    expect(step('0.00', -1, 0.25)).toBe('-0.25')
    expect(step('-2.25', -1, 0.25)).toBe('-2.50')
    expect(step('+1.75', 1, 0.25)).toBe('2.00')
  })

  it('starts from zero when empty and keeps each field its places', () => {
    expect(step('', 1, 0.25)).toBe('0.25')
    expect(step('90', 1, 1)).toBe('91')
    expect(step('31.5', 1, 0.5)).toBe('32.0')
    expect(step('8.60', -1, 0.05)).toBe('8.55')
    expect(step('14.2', 1, 0.1)).toBe('14.3')
  })
})

describe('delta', () => {
  it('is the change from a to b in exact decimals, or null when either is missing', () => {
    expect(delta('-2.00', '-2.25')).toBe('-0.25')
    expect(delta('-0.10', '0.20')).toBe('0.30')
    expect(delta('1.50', '1.50')).toBe('0.00')
    expect(delta(null, '1.50')).toBeNull()
    expect(delta('1.50', null)).toBeNull()
  })
})

describe('transpose', () => {
  it('turns minus into plus cylinder (and back) for display', () => {
    expect(transpose({ sph: '-2.00', cyl: '-0.50', axis: 90 })).toEqual({ sph: '-2.50', cyl: '0.50', axis: 180 })
    expect(transpose({ sph: '1.00', cyl: '0.75', axis: 120 })).toEqual({ sph: '1.75', cyl: '-0.75', axis: 30 })
    expect(transpose({ sph: '1.00', cyl: null, axis: null })).toEqual({ sph: '1.00', cyl: null, axis: null })
  })
})

describe('normalize and canonical', () => {
  it('reads what the counter types and writes it to the field’s places', () => {
    expect(normalize('sph', '-2.5')).toBe('-2.50')
    expect(normalize('sph', '2')).toBe('+2.00')
    expect(normalize('sph', '\u22121,75')).toBe('-1.75')
    expect(normalize('sph', 'pl')).toBe('0.00')
    expect(normalize('sph', '٢٫٢٥')).toBe('+2.25')
    expect(normalize('pd', '31')).toBe('31.0')
    expect(normalize('axis', '090')).toBe('90')
    expect(normalize('sph', '-2.30')).toBe('-2.30')
    expect(normalize('sph', '-2.333')).toBe('-2.333')
    expect(normalize('sph', 'abc')).toBe('abc')
    expect(normalize('sph', '  ')).toBe('')
  })

  it('sends text without a plus, and nothing for empty', () => {
    expect(canonical('+1.50')).toBe('1.50')
    expect(canonical('-2.25')).toBe('-2.25')
    expect(canonical('')).toBeNull()
  })
})

describe('addMonths', () => {
  it('moves a bare date by months without overflowing the month', () => {
    expect(addMonths('2026-11-02', 12)).toBe('2027-11-02')
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
  })
})

describe('the schema', () => {
  const schema = prescriptionSchema(i18n.t)
  const values = (over: Partial<PrescriptionFormValues> = {}): PrescriptionFormValues => ({
    source: 'external',
    examiner_id: '',
    doctor_name: 'د. سامي',
    clinic_name: '',
    issued_on: '',
    examined_on: '',
    purpose: ['distance'],
    pd_mode: 'bino',
    pd_binocular: '',
    spectacle: { od: { ...emptyLine(), sph: '-2.25' }, os: emptyLine() },
    contact: { od: emptyLine(), os: emptyLine() },
    recall_months: '12',
    notes: '',
    ...over,
  })
  const issues = (input: PrescriptionFormValues) => {
    const result = schema.safeParse(input)
    return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [i.path.join('.'), i.message]))
  }

  it('takes a valid prescription', () => {
    expect(issues(values())).toEqual({})
  })

  it('refuses values off the step or out of range', () => {
    const found = issues(
      values({
        spectacle: {
          od: { ...emptyLine(), sph: '-2.30', add: '4.25' },
          os: { ...emptyLine(), sph: '31.00', pd: '31.2' },
        },
        purpose: ['near'],
      }),
    )
    expect(found['spectacle.od.sph']).toBe(i18n.t('errors.multiple_of', { value: '0.25' }))
    expect(found['spectacle.od.add']).toBe(i18n.t('errors.between', { min: '+0.50', max: '+4.00' }))
    expect(found['spectacle.os.sph']).toBe(i18n.t('errors.between', { min: '-30.00', max: '+30.00' }))
  })

  it('wants an axis with a cylinder and none without, and never a zero cylinder', () => {
    expect(
      issues(values({ spectacle: { od: { ...emptyLine(), sph: '-1.00', axis: '90' }, os: emptyLine() } })),
    ).toEqual({
      'spectacle.od.axis': i18n.t('errors.prohibited'),
    })
    expect(
      issues(values({ spectacle: { od: { ...emptyLine(), sph: '-1.00', cyl: '-0.50' }, os: emptyLine() } })),
    ).toEqual({
      'spectacle.od.axis': i18n.t('errors.required'),
    })
    expect(
      issues(values({ spectacle: { od: { ...emptyLine(), sph: '-1.00', cyl: '0.00', axis: '9' }, os: emptyLine() } })),
    ).toEqual({ 'spectacle.od.cyl': i18n.t('errors.not_zero') })
  })

  it('wants a sphere on every line given, and ADD only for near work', () => {
    const found = issues(values({ spectacle: { od: { ...emptyLine(), add: '1.00' }, os: emptyLine() } }))
    expect(found['spectacle.od.sph']).toBe(i18n.t('errors.required'))
    expect(found['spectacle.od.add']).toBe(i18n.t('errors.add_not_allowed'))
  })

  it('wants the doctor of an outside prescription and the examiner of an in-shop exam', () => {
    expect(issues(values({ doctor_name: '' }))).toEqual({ doctor_name: i18n.t('errors.required') })
    expect(issues(values({ source: 'in_shop', doctor_name: '' }))).toEqual({ examiner_id: i18n.t('errors.required') })
  })

  it('wants both monocular PDs or neither', () => {
    const found = issues(
      values({ pd_mode: 'mono', spectacle: { od: { ...emptyLine(), sph: '-1.00', pd: '31.5' }, os: emptyLine() } }),
    )
    expect(found['spectacle.os.pd']).toBe(i18n.t('errors.pd_incomplete'))
  })
})
