import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

/** Placeholder until the app shell lands. */
export function HomePage() {
  const { t, i18n } = useTranslation()
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6">
      <h1 className="text-2xl font-bold">{t('home.title')}</h1>
      <p className="text-muted-foreground">{t('common.appName')}</p>
      <Button variant="outline" onClick={() => void i18n.changeLanguage(i18n.language === 'ar' ? 'en' : 'ar')}>
        {t('common.language')}
      </Button>
    </main>
  )
}
