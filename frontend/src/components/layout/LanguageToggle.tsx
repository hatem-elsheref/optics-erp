import { LanguagesIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useLanguageSwitch } from '@/lib/useLanguageSwitch'

/** Names the other language in that language ("English" / "العربية"). */
export function LanguageToggle({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { language, change, pending } = useLanguageSwitch()

  return (
    <Button
      variant="ghost"
      className={className}
      aria-label={t('common.language')}
      disabled={pending}
      onClick={() => change(language === 'ar' ? 'en' : 'ar')}
    >
      <LanguagesIcon aria-hidden strokeWidth={1.9} />
      <span className="hidden xl:inline">{t('common.language')}</span>
    </Button>
  )
}
