import i18n, { type BackendModule } from 'i18next'
import { initReactI18next } from 'react-i18next'

import ar from './ar.json'

export type Language = 'ar' | 'en'

const STORAGE_KEY = 'optics.lang'

export const directionOf = (language: string): 'rtl' | 'ltr' => (language === 'ar' ? 'rtl' : 'ltr')

function initialLanguage(): Language {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'ar'
  } catch {
    return 'ar'
  }
}

/** Keeps <html lang dir> (so Tailwind's logical utilities and Radix flip together) and the tab title in step. */
function applyDocument(language: string) {
  document.documentElement.lang = language
  document.documentElement.dir = directionOf(language)
  document.title = i18n.t('common.appName')
}

/** Arabic is in the first file the browser loads; English comes when somebody picks it. */
const loadLanguage: BackendModule = {
  type: 'backend',
  init: () => {},
  read: (language, _namespace, done) => {
    if (language !== 'en') return done(null, {})
    import('./en.json').then(
      (file) => done(null, file.default),
      (error: Error) => done(error, false),
    )
  },
}

/** Ready to draw: at once in Arabic, after its file has come in English. */
export const languageReady = i18n
  .use(loadLanguage)
  .use(initReactI18next)
  .init({
    resources: { ar: { translation: ar } },
    partialBundledLanguages: true,
    initAsync: false,
    lng: initialLanguage(),
    supportedLngs: ['ar', 'en'],
    fallbackLng: 'ar',
    interpolation: { escapeValue: false },
  })

applyDocument(i18n.language)

i18n.on('languageChanged', (language) => {
  applyDocument(language)
  try {
    localStorage.setItem(STORAGE_KEY, language)
  } catch {
    /* refused storage: the choice lasts as long as the tab */
  }
})

export default i18n
