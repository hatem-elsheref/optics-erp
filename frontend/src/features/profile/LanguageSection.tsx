import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useLanguageSwitch } from '@/lib/useLanguageSwitch'

const LANGUAGES = [
  { value: 'ar', label: 'profile.arabic' },
  { value: 'en', label: 'profile.english' },
] as const

export function LanguageSection() {
  const { t } = useTranslation()
  const { language, change, pending } = useLanguageSwitch()

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-lg font-semibold">{t('profile.language')}</legend>
      <div className="flex gap-2">
        {LANGUAGES.map(({ value, label }) => (
          <Button
            key={value}
            lang={value}
            variant={language === value ? 'default' : 'outline'}
            aria-pressed={language === value}
            aria-disabled={pending || undefined}
            onClick={() => change(value)}
          >
            {t(label)}
          </Button>
        ))}
      </div>
    </fieldset>
  )
}
