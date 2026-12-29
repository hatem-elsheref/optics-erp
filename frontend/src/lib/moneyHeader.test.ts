import { describe, expect, it } from 'vitest'

import i18n from '@/i18n'

import { moneyHeader } from './moneyHeader'

describe('money column headings', () => {
  it('add the currency once, in both languages', async () => {
    expect(moneyHeader(i18n.t, 'السعر')).toBe('السعر (ج.م)')
    await i18n.changeLanguage('en')
    expect(moneyHeader(i18n.t, 'Price')).toBe('Price (EGP)')
  })
})
