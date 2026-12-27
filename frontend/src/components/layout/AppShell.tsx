import { motion } from 'motion/react'
import { Suspense, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router'

import { Loader } from '@/components/Loader'
import { pageEnter } from '@/lib/motion'
import { useDesktop } from '@/lib/useMediaQuery'

import { BottomNav } from './BottomNav'
import { CommandPalette } from './CommandPalette'
import { DesktopSidebar } from './DesktopSidebar'
import { Header } from './Header'
import { MoreSheet } from './MoreSheet'
import { OfflineBanner } from './OfflineBanner'
import { ScreenBoundary } from './ScreenBoundary'
import { SuspendedBanner } from './SuspendedBanner'

/**
 * Layout route around every signed-in screen. Desktop: the sidebar beside the page. Phone and tablet (< lg): one way
 * into the menu, the bottom bar and its "more" sheet; the header carries the active branch. A screen renders into
 * `<main>`.
 */
export function AppShell() {
  const { t, i18n } = useTranslation()
  const { pathname } = useLocation()
  const desktop = useDesktop()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)

  // Ctrl+K or ⌘K. The physical key (code) makes it work on the Arabic layout, where `key` is another letter.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const isK = event.code === 'KeyK' || event.key.toLowerCase() === 'k'
      if (isK && (event.ctrlKey || event.metaKey) && !event.altKey) {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:start-3 focus:top-3"
      >
        {t('shell.skip')}
      </a>

      {desktop && <DesktopSidebar />}

      <div className="flex min-w-0 flex-1 flex-col">
        <SuspendedBanner />
        <OfflineBanner />
        <Header compact={!desktop} onOpenPalette={() => setPaletteOpen(true)} />
        <main
          id="main"
          tabIndex={-1}
          className="flex-1 px-4 pt-6 pb-[calc(var(--tabbar-h)+1.5rem)] outline-none sm:px-6 lg:px-8 lg:pt-7"
        >
          <div className="mx-auto w-full max-w-[1440px]">
            <ScreenBoundary key={pathname}>
              {/* Each screen comes in softly from the reading side; nothing waits for the old one to leave. */}
              <motion.div {...pageEnter(i18n.dir() === 'rtl')}>
                <Suspense fallback={<Loader size="sm" />}>
                  <Outlet />
                </Suspense>
              </motion.div>
            </ScreenBoundary>
          </div>
        </main>
      </div>

      {!desktop && (
        <>
          <BottomNav onMore={() => setMoreOpen(true)} />
          <MoreSheet open={moreOpen} onOpenChange={setMoreOpen} />
        </>
      )}
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  )
}
