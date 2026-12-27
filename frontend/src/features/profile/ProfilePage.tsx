import { useTranslation } from 'react-i18next'

import { LanguageSection } from './LanguageSection'
import { PasswordForm } from './PasswordForm'

/** One's own account. Everyone signed in has it. */
export function ProfilePage() {
  const { t } = useTranslation()

  return (
    <div className="flex max-w-md flex-col gap-8">
      <h1 className="text-2xl font-bold">{t('nav.profile')}</h1>
      <PasswordForm />
      <LanguageSection />
    </div>
  )
}
