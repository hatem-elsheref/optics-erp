import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router'

import { Header } from './Header'
import { ScreenBoundary } from './ScreenBoundary'
import { Sidebar } from './Sidebar'
import { SuspendedBanner } from './SuspendedBanner'

/** Layout route around every signed-in screen. A screen renders into `<main>`. */
export function AppShell() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  return (
    <div className="flex min-h-dvh flex-col">
      <SuspendedBanner />
      <Header />
      <div className="flex flex-1 flex-col md:flex-row">
        <Sidebar />
        <main className="min-w-0 flex-1 p-4 md:p-6">
          <ScreenBoundary key={pathname}>
            <Suspense fallback={<output>{t('common.loading')}</output>}>
              <Outlet />
            </Suspense>
          </ScreenBoundary>
        </main>
      </div>
    </div>
  )
}
