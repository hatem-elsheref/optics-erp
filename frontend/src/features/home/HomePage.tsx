import { useTranslation } from 'react-i18next'

import { useAuth } from '@/lib/session'

export function HomePage() {
  const { t } = useTranslation()
  const { me } = useAuth()
  return (
    <>
      <h1 className="text-2xl font-bold">{t('home.title')}</h1>
      <p className="text-muted-foreground">{me.name}</p>
    </>
  )
}
