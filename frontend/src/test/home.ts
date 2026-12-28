import ar from '@/i18n/ar.json'
import en from '@/i18n/en.json'

/**
 * The home screen's heading, whatever the hour and the layout: the greeting (classic, timeline) or the brief's
 * headline (the default layout), in the given language, with any name or shop.
 */
export function greeting(language: 'ar' | 'en' = 'ar'): RegExp {
  const home = (language === 'ar' ? ar : en).home
  const lines = [
    ...Object.values(home.greeting),
    ...Object.values(home.brief.headline.calm),
    ...Object.values(home.brief.headline.watch),
  ]
  const words = lines.map((line) => line.split('{{')[0]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return new RegExp(`^(${words.join('|')})`)
}
