import { useTranslation } from 'react-i18next'

import { PageHeader } from '@/components/ui/page-header'

import { AccountCard } from './AccountCard'
import { LanguageSection } from './LanguageSection'
import { PasswordForm } from './PasswordForm'

/** One's own account. Everyone signed in has it. */
export function ProfilePage() {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('nav.profile')} description={t('profile.description')} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <AccountCard />
        <div className="flex flex-col gap-5">
          <PasswordForm />
          <LanguageSection />
        </div>
      </div>
    </div>
  )
}
