import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'

import { Header } from './Header'
import { Sidebar } from './Sidebar'
import { SuspendedBanner } from './SuspendedBanner'

/** Layout route around every signed-in screen. A screen renders into `<main>`. */
export function AppShell() {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-dvh flex-col">
      <SuspendedBanner />
      <Header />
      <div className="flex flex-1 flex-col md:flex-row">
        <Sidebar />
        <main className="min-w-0 flex-1 p-4 md:p-6">
          <Suspense fallback={<output>{t('common.loading')}</output>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
