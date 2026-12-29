import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { toast } from 'sonner'

import ar from './ar.json'
import { featureWordsIn } from './features'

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
  document.title = i18n.t('app.name')
}

/** Arabic, the default and the fallback, is in the first load; English comes when it is wanted. */
void i18n.use(initReactI18next).init({
  resources: { ar: { translation: ar } },
  initAsync: false,
  lng: 'ar',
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

/** Languages whose first-load words are here (a feature's words may come into a bundle before them). */
const ready = new Set<Language>(['ar'])

/** Whether the language's words are here, fetching them if need be. */
async function loadWords(language: Language) {
  if (ready.has(language)) return true
  try {
    const { default: words } = await import('./en.json')
    i18n.addResourceBundle(language, 'translation', words, true, true)
    ready.add(language)
    return true
  } catch {
    return false
  }
}

/**
 * The one way to change language: only once its words have come. Otherwise it says so and everything stays as it is,
 * saved choice included. False says nothing changed, so nothing is to be saved on the account either.
 */
export async function switchLanguage(language: Language) {
  // The words of the screens already opened (suppliers, purchases…) too, so none is left in keys.
  if (!(await loadWords(language)) || !(await featureWordsIn(language))) {
    toast.error(i18n.t('errors.network'))
    return false
  }
  await i18n.changeLanguage(language)
  return true
}

/**
 * Ready to draw: at once in Arabic, after its file has come in English. Without the file the app is drawn in Arabic,
 * and the English choice stays saved for the next visit.
 */
export const languageReady = (async () => {
  if (initialLanguage() !== 'en') return
  if (await loadWords('en')) await i18n.changeLanguage('en')
  else applyDocument('ar')
})()

export default i18n
