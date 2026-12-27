import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useLanguageSwitch } from '@/lib/useLanguageSwitch'

export function LanguageToggle() {
  const { t } = useTranslation()
  const { language, change, pending } = useLanguageSwitch()

  return (
    <Button variant="ghost" size="sm" disabled={pending} onClick={() => change(language === 'ar' ? 'en' : 'ar')}>
      {t('common.language')}
    </Button>
  )
}
