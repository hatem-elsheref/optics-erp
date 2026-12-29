import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'

import { canAny, useAuth } from '@/lib/session'
import { cn } from '@/lib/utils'

import { usePageTitleOf, type Crumb } from './pageTitle'
import { screens } from './screens'
import { screenOf } from './useScreens'

const link =
  '-mx-1 block min-w-0 truncate rounded-md px-1 py-0.5 font-medium text-muted-foreground transition-colors hover:bg-primary/10 hover:text-foreground'
/** Below `lg` the last link is the only way back: a finger-sized target with an arrow pointing back. */
const backLink = 'max-lg:-mx-2 max-lg:flex max-lg:min-h-10 max-lg:items-center max-lg:gap-1 max-lg:px-2'

/**
 * Where you are, as a trail: the shop (home), any screen this one sits in, the screen, the steps a page named, then the
 * page itself (`usePageTitle`). Every step but the last links. Below `lg` (no sidebar) only the last link and the page show.
 * An outer screen the person may not open is left out (it would only lead to "forbidden"). On a top-level screen (its
 * heading names it) only the shop shows, as a quiet label.
 */
export function Breadcrumb() {
  const { t, i18n } = useTranslation()
  const { pathname } = useLocation()
  const { me, can } = useAuth()
  const page = usePageTitleOf(pathname)
  const screen = screenOf(pathname)
  const rtl = i18n.dir() === 'rtl'
  const Separator = rtl ? ChevronLeftIcon : ChevronRightIcon
  const Back = rtl ? ChevronRightIcon : ChevronLeftIcon

  const outer = screen
    ? Object.values(screens)
        .filter(({ path }) => path !== '/' && path !== screen.path && screen.path.startsWith(`${path}/`))
        .filter(({ permission }) => permission === null || canAny(can, permission))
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

  // A top-level screen already says its name in its heading: the trail is only the shop, quietly (nothing on a phone).
  if (steps.length === 0 && !page) {
    return (
      <nav aria-label={t('shell.breadcrumb')} className="min-w-0 max-lg:hidden">
        <p className="truncate text-sm text-muted-foreground">{me.tenant.name}</p>
      </nav>
    )
  }

  return (
    <nav aria-label={t('shell.breadcrumb')} className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm whitespace-nowrap">
        <li className="hidden min-w-0 shrink-[2] lg:block">
          <Link to="/" className={link}>
            {me.tenant.name}
          </Link>
        </li>
        {steps.map((step, at) => (
          <Fragment key={`${at}:${step.to}`}>
            <Chevron icon={Separator} className="max-lg:hidden" />
            <li
              className={cn(
                'min-w-0 shrink-[2]',
                at !== shown && 'max-lg:hidden',
                at === shown && 'max-w-[45%] shrink-0',
              )}
            >
              <Link to={step.to} className={cn(link, at === shown && backLink)}>
                {at === shown && <Back aria-hidden className="size-4 shrink-0 lg:hidden" />}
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
