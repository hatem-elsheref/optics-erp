import i18n, { type BackendModule } from 'i18next'
import { initReactI18next } from 'react-i18next'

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

/** Keeps <html lang dir> (so Tailwind's logical utilities and Radix flip together) in step. */
function applyDocument(language: string) {
  document.documentElement.lang = language
  document.documentElement.dir = directionOf(language)
  document.title = i18n.exists('app.name') ? i18n.t('app.name') : document.title
}

/** Only the language in use is downloaded; the other comes when somebody picks it. */
const loadLanguage: BackendModule = {
  type: 'backend',
  init: () => {},
  read: (language, _namespace, done) => {
    const file = language === 'en' ? import('./en.json') : import('./ar.json')
    file.then(
      ({ default: words }) => done(null, words),
      (error: Error) => done(error, false),
    )
  },
}

/** Ready to draw once the language's file has come. */
export const languageReady = i18n
  .use(loadLanguage)
  .use(initReactI18next)
  .init({
    initAsync: false,
    lng: initialLanguage(),
    supportedLngs: ['ar', 'en'],
    // A fallback would download the other language too; `i18n.test.ts` holds both to the same keys.
    fallbackLng: false,
    interpolation: { escapeValue: false },
  })
  .then(() => applyDocument(i18n.language))

applyDocument(initialLanguage())

i18n.on('languageChanged', (language) => {
  applyDocument(language)
  try {
    localStorage.setItem(STORAGE_KEY, language)
  } catch {
    /* refused storage: the choice lasts as long as the tab */
  }
})

export default i18n
