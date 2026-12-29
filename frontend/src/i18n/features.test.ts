import i18next from 'i18next'
import { afterEach, describe, expect, it } from 'vitest'

import { switchLanguage } from '.'
import { featureWords } from './features'
import purchasesEn from './features/purchases.en.json'
import suppliersAr from './features/suppliers.ar.json'
import suppliersEn from './features/suppliers.en.json'

const KEY = 'suppliers.add'

afterEach(async () => {
  await i18next.changeLanguage('ar')
})

describe("a feature's words", () => {
  it('are not in the first load: a screen asks for them, and they come before it draws', async () => {
    expect(i18next.exists(KEY)).toBe(false)

    await featureWords('suppliers')

    expect(i18next.t(KEY)).toBe(suppliersAr.add)
    // The rest of the bundle is untouched by the merge.
    expect(i18next.t('nav.suppliers')).not.toBe('nav.suppliers')
  })

  it('follow a language switch for every feature already asked for', async () => {
    await featureWords('suppliers')

    await expect(switchLanguage('en')).resolves.toBe(true)

    expect(i18next.t(KEY)).toBe(suppliersEn.add)
  })

  it('catch up with a language switch that lands while they are coming', async () => {
    const coming = featureWords('purchases')
    await i18next.changeLanguage('en')
    await coming

    expect(i18next.t('purchases.view.return')).toBe(purchasesEn.view.return)
  })
})
