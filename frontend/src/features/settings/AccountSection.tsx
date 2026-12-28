import { ArrowLeftIcon, ArrowRightIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/session'
import { roleLabel } from '@/lib/roles'

import { Group } from './Group'

/** Who is signed in, and the way to the profile page (name, mobile and password stay there). */
export function AccountSection() {
  const { t, i18n } = useTranslation()
  const { me } = useAuth()
  const Arrow = i18n.dir() === 'rtl' ? ArrowLeftIcon : ArrowRightIcon

  return (
    <Group title={t('settings.account.title')} hint={t('settings.account.hint')}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-bold">
            <bdi>{me.name}</bdi>
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            <bdi>{roleLabel(me.role, t)}</bdi> · <bdi>{me.tenant.name}</bdi>
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/profile">
            {t('settings.account.open')}
            <Arrow aria-hidden />
          </Link>
        </Button>
      </div>
    </Group>
  )
}
