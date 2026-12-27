import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { useSaveLocale } from './hooks'

/** Switches at once, then saves it on the account. A read-only shop keeps the choice in this browser only. */
export function LanguageToggle() {
  const { t, i18n } = useTranslation()
  const save = useSaveLocale()

  const toggle = () => {
    const next = i18n.language === 'ar' ? 'en' : 'ar'
    void i18n.changeLanguage(next)
    save.mutate(next)
  }

  return (
    <Button variant="ghost" size="sm" disabled={save.isPending} onClick={toggle}>
      {t('common.language')}
    </Button>
  )
}
