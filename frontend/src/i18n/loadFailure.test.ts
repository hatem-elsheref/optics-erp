import i18next from 'i18next'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import ar from './ar.json'
import en from './en.json'

/** The app's i18n started afresh, with the English file refusing to come. */
async function start(saved: 'ar' | 'en') {
  localStorage.setItem('optics.lang', saved)
  document.documentElement.lang = saved
  document.documentElement.dir = saved === 'ar' ? 'rtl' : 'ltr'
  // As on a fresh page: the copy `setup.ts` loaded must not hear this one start.
  i18next.off('languageChanged')
  vi.resetModules()
  vi.doMock('./en.json', () => {
    throw new TypeError('Failed to fetch dynamically imported module')
  })
  const loaded = await import('.')
  await loaded.languageReady
  return loaded
}

describe('when the English file cannot be fetched', () => {
  beforeEach(() => vi.spyOn(toast, 'error'))

  // The instance is one for the whole file: put back what the other tests expect.
  afterEach(async () => {
    vi.doUnmock('./en.json')
    vi.restoreAllMocks()
    i18next.addResourceBundle('en', 'translation', en)
    await i18next.changeLanguage('ar')
  })

  it('starts in Arabic, never in keys, and keeps the choice for next time', async () => {
    const { default: i18n } = await start('en')

    expect(i18n.language).toBe('ar')
    expect(i18n.t('errors.network')).toBe(ar.errors.network)
    expect(document.documentElement).toMatchObject({ lang: 'ar', dir: 'rtl' })
    expect(document.title).toBe(ar.app.name)
    expect(localStorage.getItem('optics.lang')).toBe('en')
  })

  it('stays in Arabic when English is picked, says why and saves nothing', async () => {
    const { default: i18n, switchLanguage } = await start('ar')

    await expect(switchLanguage('en')).resolves.toBe(false)

    expect(i18n.language).toBe('ar')
    expect(i18n.t('errors.network')).toBe(ar.errors.network)
    expect(document.documentElement).toMatchObject({ lang: 'ar', dir: 'rtl' })
    expect(localStorage.getItem('optics.lang')).toBe('ar')
    expect(toast.error).toHaveBeenCalledWith(ar.errors.network)
  })
})
