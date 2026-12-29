/**
 * The words of a feature that is not on the first paint (suppliers, purchases, transfers) live in their own files,
 * one per language, and are merged into the one `translation` bundle under their top key (`suppliers.…`), so every
 * `t('suppliers.add')` reads as before. A screen's route asks for them beside its code (`featureWords` in its lazy
 * loader), so the screen never draws before they are here: raw keys cannot flash. A language switch fetches every
 * feature already asked for (`switchLanguage` waits for `featureWordsIn`).
 */
import i18n from 'i18next'

type Language = 'ar' | 'en'
type Words = { default: Record<string, unknown> }

const FILES = {
  suppliers: { ar: () => import('./features/suppliers.ar.json'), en: () => import('./features/suppliers.en.json') },
  purchases: { ar: () => import('./features/purchases.ar.json'), en: () => import('./features/purchases.en.json') },
  transfers: { ar: () => import('./features/transfers.ar.json'), en: () => import('./features/transfers.en.json') },
} satisfies Record<string, Record<Language, () => Promise<Words>>>

export type Feature = keyof typeof FILES

/** Features some screen has asked for: a language switch brings their words too. */
const wanted = new Set<Feature>()
const loaded = new Set<string>()

const languageOf = (language: string): Language => (language === 'en' ? 'en' : 'ar')

async function load(feature: Feature, language: Language) {
  const key = `${language}:${feature}`
  if (loaded.has(key)) return
  const { default: words } = await FILES[feature][language]()
  i18n.addResourceBundle(language, 'translation', { [feature]: words }, true, true)
  loaded.add(key)
}

/**
 * The current language's words of these features; rejects when a file cannot come (the screen's failure page). A
 * language switch that landed while they were coming (it fetched only what was wanted before) is caught up here.
 */
export async function featureWords(...features: Feature[]) {
  for (const feature of features) wanted.add(feature)
  let language: Language
  do {
    language = languageOf(i18n.language)
    await Promise.all(features.map((feature) => load(feature, language)))
  } while (languageOf(i18n.language) !== language)
}

/** Whether every feature asked for so far has its words in this language, fetching them if need be. */
export async function featureWordsIn(language: Language) {
  try {
    await Promise.all([...wanted].map((feature) => load(feature, language)))
    return true
  } catch {
    return false
  }
}

/** A screen whose words are not in the first load: its code and its feature's words come together (route `lazy()`). */
export async function withWords<Module>(load: Promise<Module>, ...features: Feature[]) {
  const [module] = await Promise.all([load, featureWords(...features)])
  return module
}
