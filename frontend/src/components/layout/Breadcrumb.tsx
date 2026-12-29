import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'

import { useAuth } from '@/lib/session'
import { cn } from '@/lib/utils'

import { usePageTitleOf, type Crumb } from './pageTitle'
import { screens } from './screens'
import { screenOf } from './useScreens'

const link =
  '-mx-1 block min-w-0 truncate rounded-md px-1 py-0.5 font-medium text-muted-foreground transition-colors hover:bg-primary/10 hover:text-foreground'

/**
 * Where you are, as a trail: the shop (home), any screen this one sits in, the screen, the steps a page named, then the
 * page itself (`usePageTitle`). Every step but the last links. Below `lg` (no sidebar) only the last link and the page show.
 */
export function Breadcrumb() {
  const { t, i18n } = useTranslation()
  const { pathname } = useLocation()
  const { me } = useAuth()
  const page = usePageTitleOf(pathname)
  const screen = screenOf(pathname)
  const Separator = i18n.dir() === 'rtl' ? ChevronLeftIcon : ChevronRightIcon

  const outer = screen
    ? Object.values(screens)
        .filter(({ path }) => path !== '/' && path !== screen.path && screen.path.startsWith(`${path}/`))
        .sort((a, b) => a.path.length - b.path.length)
    : []
  const steps: Crumb[] = [
    ...outer.map(({ path, label }) => ({ label: t(label), to: path })),
    ...(screen ? [{ label: t(screen.label), to: screen.path }] : []),
    ...(page?.parents ?? []),
  ]
  // The last step is the page itself, unless the page named itself or the path goes deeper than its screen.
  const current = page ? page.title : pathname === screen?.path ? steps.pop()?.label : undefined
  const shown = steps.length - 1

  return (
    <nav aria-label={t('shell.breadcrumb')} className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm whitespace-nowrap">
        <li className="hidden min-w-0 shrink-[2] lg:block">
          {pathname === '/' ? (
            <span className="block truncate text-muted-foreground">{me.tenant.name}</span>
          ) : (
            <Link to="/" className={link}>
              {me.tenant.name}
            </Link>
          )}
        </li>
        {steps.map((step, at) => (
          <Fragment key={step.to}>
            <Chevron icon={Separator} className="max-lg:hidden" />
            <li
              className={cn(
                'min-w-0 shrink-[2]',
                at !== shown && 'max-lg:hidden',
                at === shown && 'max-w-[45%] shrink-0',
              )}
            >
              <Link to={step.to} className={link}>
                <span dir="auto" className="block truncate">
                  {step.label}
                </span>
              </Link>
            </li>
          </Fragment>
        ))}
        {current !== undefined && (
          <>
            <Chevron icon={Separator} className={steps.length === 0 ? 'max-lg:hidden' : undefined} />
            <li aria-current="page" className="min-w-0 truncate text-base font-bold tracking-tight">
              <span dir="auto" className="block truncate">
                {current}
              </span>
            </li>
          </>
        )}
      </ol>
    </nav>
  )
}

function Chevron({ icon: Icon, className }: { icon: typeof ChevronLeftIcon; className?: string }) {
  return (
    <li aria-hidden className={cn('shrink-0', className)}>
      <Icon className="size-3.5 text-muted-foreground/60" />
    </li>
  )
}
