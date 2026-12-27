import { GlobeIcon, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { LoginBand, LoginBrand } from './LoginBrand'
import { LoginCorner } from './LoginCorner'
import { shopHost } from './shopHost'

const shop = shopHost(
  window.location.host,
  import.meta.env.DEV ? (import.meta.env.VITE_DEV_TENANT_ORIGIN as string | undefined) : undefined,
)

/**
 * The frame of every page before (or at the door of) the app: sign-in, forgot password, choosing a password.
 * Wide screens: the content on the start side, the brand panel on the end side. Phone: one column under a coloured
 * band. Language and theme stay in reach; `corner` adds something beside them (sign out on the forced change).
 */
export function AuthLayout({ children, corner }: { children: ReactNode; corner?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex min-h-dvh flex-col">
        <LoginBand>
          <div className="flex items-center gap-1">
            {corner}
            <LoginCorner onBrand />
          </div>
        </LoginBand>

        <header className="hidden items-center justify-end gap-1 px-8 pt-6 lg:flex xl:px-12">
          {corner}
          <LoginCorner />
        </header>

        <main className="relative -mt-5 flex flex-1 items-start justify-center rounded-t-[1.25rem] bg-background px-5 pt-8 pb-10 sm:items-center lg:mt-0 lg:rounded-none lg:px-8 lg:py-12">
          <div className="login-in w-full max-w-[24rem]">{children}</div>
        </main>

        <footer className="px-8 pb-6 text-center text-xs text-muted-foreground lg:hidden">{t('common.appName')}</footer>
      </div>

      <LoginBrand />
    </div>
  )
}

/** The shop this page belongs to (its address), when there is one. */
export function ShopChip({ className }: { className?: string }) {
  const { t } = useTranslation()
  if (!shop) return null
  return (
    <p
      className={cn(
        'mb-5 inline-flex max-w-full items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground',
        className,
      )}
    >
      <GlobeIcon aria-hidden className="size-3.5 shrink-0" />
      <span className="sr-only">{t('auth.shopAt')}</span>
      <span dir="ltr" className="truncate">
        {shop}
      </span>
    </p>
  )
}

/** The page's one heading and its line under it. */
export function AuthHeading({ title, lead, icon }: { title: string; lead?: ReactNode; icon?: ReactNode }) {
  return (
    <>
      {icon}
      <h1 className="text-2xl font-extrabold tracking-tight text-balance sm:text-3xl">{title}</h1>
      {lead && <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{lead}</p>}
    </>
  )
}

/** A calm notice inside an auth form: a wait, a refused account, a failure with no field. Announced. */
export function AuthAlert({
  tone = 'danger',
  icon: Icon,
  children,
}: {
  tone?: 'danger' | 'warning' | 'info'
  icon: LucideIcon
  children: ReactNode
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-3 rounded-xl border px-3.5 py-3 text-sm',
        tone === 'danger' && 'border-destructive/25 bg-destructive/8 text-destructive',
        tone === 'warning' && 'border-warning/25 bg-warning/8 text-warning',
        tone === 'info' && 'border-border bg-muted/50 text-foreground',
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1 leading-relaxed font-medium">{children}</div>
    </div>
  )
}
