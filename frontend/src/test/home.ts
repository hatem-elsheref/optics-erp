import ar from '@/i18n/ar.json'
import en from '@/i18n/en.json'

/** The home screen's heading, whatever the hour: the greeting of the language, with any name. */
export function greeting(language: 'ar' | 'en' = 'ar'): RegExp {
  const words = Object.values((language === 'ar' ? ar : en).home.greeting).map((line) => line.split('{{')[0])
  return new RegExp(`^(${words.join('|')})`)
}
