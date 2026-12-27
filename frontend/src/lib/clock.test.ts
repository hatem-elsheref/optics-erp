import { describe, expect, it } from 'vitest'

import { cairoInstant, cairoWallTime, formatTime, parseTime } from './clock'

describe('parseTime', () => {
  it.each([
    ['14:30', '14:30'],
    ['2:30 م', '14:30'],
    ['2:30م', '14:30'],
    ['٢:٣٠ م', '14:30'],
    ['12:05 ص', '00:05'],
    ['12:05 م', '12:05'],
    ['2:30 pm', '14:30'],
    ['2.30am', '02:30'],
    ['9', '09:00'],
    ['930', '09:30'],
    ['1430', '14:30'],
    ['0:00', '00:00'],
  ])('reads %s as %s', (text, time) => expect(parseTime(text)).toBe(time))

  it.each(['', 'abc', '25:00', '10:75', '13:00 م', '0:30 pm'])('refuses %s', (text) =>
    expect(parseTime(text)).toBeNull(),
  )
})

describe('formatTime', () => {
  it('shows ص/م in Arabic, AM/PM in English, or 24 hours', () => {
    expect(formatTime('14:30', 'ar')).toBe('2:30 م')
    expect(formatTime('00:05', 'ar')).toBe('12:05 ص')
    expect(formatTime('12:00', 'en')).toBe('12:00 PM')
    expect(formatTime('09:15', 'en', 24)).toBe('09:15')
  })
})

describe('Cairo wall time', () => {
  it('turns a Cairo date and time into the instant, and back', () => {
    // Winter: UTC+2.
    expect(cairoInstant('2026-12-27', '14:30')).toBe('2026-12-27T14:30:00+02:00')
    expect(cairoWallTime('2026-12-27T12:30:00Z')).toEqual({ date: '2026-12-27', time: '14:30' })
    // Summer time (UTC+3) since 2023.
    expect(cairoInstant('2026-07-01', '09:00')).toBe('2026-07-01T09:00:00+03:00')
    expect(cairoWallTime('2026-07-01T06:00:00Z')).toEqual({ date: '2026-07-01', time: '09:00' })
  })
})
