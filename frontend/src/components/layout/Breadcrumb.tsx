import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { useAuth } from '@/lib/session'

import { screenOf } from './useScreens'

/** Where you are: the shop, then the screen. The screen is the page itself, so neither part links. */
export function Breadcrumb() {
  const { t, i18n } = useTranslation()
  const { pathname } = useLocation()
  const { me } = useAuth()
  const screen = screenOf(pathname)
  const Separator = i18n.dir() === 'rtl' ? ChevronLeftIcon : ChevronRightIcon

  return (
    <nav aria-label={t('shell.breadcrumb')} className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        <li className="hidden min-w-0 truncate text-muted-foreground md:block">{me.tenant.name}</li>
        {screen && (
          <>
            <li aria-hidden className="hidden md:block">
              <Separator className="size-3.5 text-muted-foreground/60" />
            </li>
            <li aria-current="page" className="min-w-0 truncate text-base font-bold tracking-tight">
              {t(screen.label)}
            </li>
          </>
        )}
      </ol>
    </nav>
  )
}
