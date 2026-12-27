import { expect, it } from 'vitest'

import { colourOf, initialsOf } from './initials'

it('takes two letters of a Latin name and one of an Arabic one', () => {
  expect(initialsOf('Demo Owner')).toBe('DO')
  expect(initialsOf('mona')).toBe('M')
  expect(initialsOf('منى سعيد')).toBe('م')
  expect(initialsOf('  ')).toBe('?')
})

it('gives a name the same colour every time', () => {
  expect(colourOf('سارة')).toBe(colourOf(' سارة '))
  expect(colourOf('سارة')).toMatch(/^bg-avatar-\d\/15 text-avatar-\d$/)
})
