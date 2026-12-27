import { MoonIcon, SlidersHorizontalIcon, SunIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { setTheme, useTheme } from '@/lib/theme'
import { useLanguageSwitch } from '@/lib/useLanguageSwitch'

import { ChoiceRow, SettingsCard, choiceClass } from './SettingsCard'

const LANGUAGES = [
  { value: 'ar', label: 'profile.arabic' },
  { value: 'en', label: 'profile.english' },
] as const

/** Language (saved to the account) and theme (this browser). */
export function LanguageSection() {
  const { t } = useTranslation()
  const { language, change, pending } = useLanguageSwitch()
  const theme = useTheme()

  return (
    <SettingsCard
      icon={SlidersHorizontalIcon}
      title={t('profile.preferences')}
      description={t('profile.preferencesHint')}
    >
      <div className="flex max-w-md flex-col gap-5">
        <ChoiceRow label={t('profile.language')}>
          {LANGUAGES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              lang={value}
              className={choiceClass}
              aria-pressed={language === value}
              aria-disabled={pending || undefined}
              onClick={() => change(value)}
            >
              {t(label)}
            </button>
          ))}
        </ChoiceRow>
        <ChoiceRow label={t('profile.theme')}>
          {(['dark', 'light'] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={choiceClass}
              aria-pressed={theme === value}
              onClick={() => setTheme(value)}
            >
              {value === 'dark' ? <MoonIcon aria-hidden /> : <SunIcon aria-hidden />}
              {t(value === 'dark' ? 'profile.dark' : 'profile.light')}
            </button>
          ))}
        </ChoiceRow>
      </div>
    </SettingsCard>
  )
}
