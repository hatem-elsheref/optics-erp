import { describe, expect, it } from 'vitest'

import { addMoney, formatMoney, mulMoney } from './money'

describe('money', () => {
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
})
