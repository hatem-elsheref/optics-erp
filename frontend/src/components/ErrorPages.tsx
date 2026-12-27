import {
  ArrowRightIcon,
  CompassIcon,
  HomeIcon,
  LockIcon,
  RefreshCwIcon,
  ServerCrashIcon,
  WifiOffIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'

import { ErrorPage } from '@/components/ErrorPage'
import { Button } from '@/components/ui/button'
import { useOnline } from '@/lib/online'

function Home() {
  const { t } = useTranslation()
  return (
    <Button asChild>
      <Link to="/">
        <HomeIcon aria-hidden />
        {t('errorPages.home')}
      </Link>
    </Button>
  )
}

function Back() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <Button variant="outline" onClick={() => void navigate(-1)}>
      <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
      {t('errorPages.back')}
    </Button>
  )
}

/** 404: an address the app does not have. */
export function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <ErrorPage
      code="404"
      icon={CompassIcon}
      title={t('errorPages.notFound.title')}
      description={t('errorPages.notFound.description')}
      actions={
        <>
          <Home />
          <Back />
        </>
      }
    />
  )
}

/** 403: a screen this person's role does not open. */
export function ForbiddenPage() {
  const { t } = useTranslation()
  return (
    <ErrorPage
      code="403"
      icon={LockIcon}
      title={t('errorPages.forbidden.title')}
      description={t('errorPages.forbidden.description')}
      actions={<Home />}
    />
  )
}

/** 500 or offline: a screen that broke or could not be fetched. A whole reload, since `lazy()` keeps a failure. */
export function ScreenFailedPage() {
  const { t } = useTranslation()
  const online = useOnline()
  const kind = online ? 'failed' : 'offline'
  return (
    <ErrorPage
      code={online ? '500' : undefined}
      icon={online ? ServerCrashIcon : WifiOffIcon}
      title={t(`errorPages.${kind}.title`)}
      description={t(`errorPages.${kind}.description`)}
      actions={
        <>
          <Button onClick={() => window.location.reload()}>
            <RefreshCwIcon aria-hidden />
            {t('common.reload')}
          </Button>
          <Home />
        </>
      }
    />
  )
}
