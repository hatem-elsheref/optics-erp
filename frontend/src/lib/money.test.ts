import { describe, expect, it } from 'vitest'

import { addMoney, compareMoney, floorMoney, formatMoney, mulMoney, subMoney } from './money'

describe('money', () => {
  it('rounds down to the piaster for a ceiling that must not be passed', () => {
    expect(floorMoney('16.6666')).toBe('16.66')
    expect(floorMoney('10.0000')).toBe('10.00')
    expect(floorMoney('0.0099')).toBe('0.00')
    expect(floorMoney('7')).toBe('7.00')
    expect(floorMoney('-1.001')).toBe('-1.01')
    expect(floorMoney('x')).toBeNull()
  })

  it('writes two places with grouped Latin digits in both languages', () => {
    expect(formatMoney('1250', 'ar')).toBe('1,250.00')
    expect(formatMoney('1234567.5', 'en')).toBe('1,234,567.50')
    expect(formatMoney('0', 'ar')).toBe('0.00')
  })

  it('rounds a four-place cost and writes a real minus', () => {
    expect(formatMoney('12.3350', 'ar')).toBe('12.34')
    expect(formatMoney('-5.5', 'ar')).toBe('−5.50')
    expect(formatMoney('', 'ar')).toBe('')
  })

  it('adds and multiplies on whole piasters, never floats', () => {
    expect(addMoney('0.10', '0.20')).toBe('0.30')
    expect(addMoney('1', '-1.50')).toBe('-0.50')
    expect(mulMoney('999999999999.99', 3)).toBe('2999999999999.97')
    expect(mulMoney('19.99', 100)).toBe('1999.00')
    expect(mulMoney('x', 1)).toBeNull()
  })

  it('multiplies a four-place unit cost at full precision and rounds once', () => {
    expect(mulMoney('0.1250', 10)).toBe('1.25')
    expect(mulMoney('10.0049', 100)).toBe('1000.49')
    expect(mulMoney('10.0050', 1)).toBe('10.01')
    expect(mulMoney('-0.0050', 1)).toBe('-0.01')
    expect(mulMoney('0.0040', 1)).toBe('0.00')
    expect(mulMoney('12.3456', -3)).toBe('-37.04')
  })

  it('compares on whole piasters, a third place rounded half up', () => {
    expect(compareMoney('10', '10.00')).toBe(0)
    expect(compareMoney('10.005', '10.01')).toBe(0)
    expect(compareMoney('10.004', '10.00')).toBe(0)
    expect(compareMoney('10.0049', '10.01')).toBe(-1)
    expect(compareMoney('1250.00', '999.99')).toBe(1)
    expect(compareMoney('0.10', '0.2')).toBe(-1)
  })

  it('compares negatives and zeros of any spelling', () => {
    expect(compareMoney('-0.00', '0')).toBe(0)
    expect(compareMoney('-5.50', '0')).toBe(-1)
    expect(compareMoney('-5.50', '-10')).toBe(1)
    expect(compareMoney('-0.005', '-0.01')).toBe(0)
  })

  it('answers null, not a guess, when either side is not decimal text', () => {
    expect(compareMoney('abc', '0')).toBeNull()
    expect(compareMoney('0', '')).toBeNull()
    expect(compareMoney('1,250.00', '0')).toBeNull()
    expect(compareMoney('٥', '0')).toBeNull()
  })
})

describe('subMoney', () => {
  it('takes one amount from another on whole piasters', () => {
    expect(subMoney('1000.00', '50')).toBe('950.00')
    expect(subMoney('0.30', '0.10')).toBe('0.20')
    expect(subMoney('10', '12.5')).toBe('-2.50')
    expect(subMoney('abc', '1')).toBeNull()
  })
})
