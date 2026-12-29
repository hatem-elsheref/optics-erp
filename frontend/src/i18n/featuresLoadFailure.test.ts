import i18next from 'i18next'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { switchLanguage } from '.'
import { featureWords } from './features'

// Nothing in this file has fetched the English suppliers words: the mock is what the next fetch finds.
vi.mock('./features/suppliers.en.json', () => {
  throw new TypeError('Failed to fetch dynamically imported module')
})

afterEach(() => vi.restoreAllMocks())

describe("when a feature's English words cannot be fetched", () => {
  it('stays in Arabic, says why, and saves nothing', async () => {
    vi.spyOn(toast, 'error')
    await featureWords('suppliers')

    await expect(switchLanguage('en')).resolves.toBe(false)

    expect(i18next.language).toBe('ar')
    expect(i18next.t('suppliers.add')).not.toBe('suppliers.add')
    expect(localStorage.getItem('optics.lang')).not.toBe('en')
    expect(toast.error).toHaveBeenCalled()
  })

  it('fails the screen that needs them rather than draw raw keys', async () => {
    await i18next.changeLanguage('en')

    await expect(featureWords('suppliers')).rejects.toThrow()

    await i18next.changeLanguage('ar')
  })
})
