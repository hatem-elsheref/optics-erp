import { motion } from 'motion/react'
import { Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router'

import { Deferred } from '@/components/Deferred'
import { lazyNamed } from '@/lib/lazyNamed'

import { useDocumentTitle } from '@/lib/documentTitle'
import { useThemedFavicon } from '@/lib/favicon'
import { pageEnter } from '@/lib/motion'
import { useAuth } from '@/lib/session'
import { useDesktop } from '@/lib/useMediaQuery'
import { useOpenedOnce } from '@/lib/useOpenedOnce'

import { BottomNav } from './BottomNav'
import { DesktopSidebar } from './DesktopSidebar'
import { Header } from './Header'
import { OfflineBanner } from './OfflineBanner'
import { ScreenBoundary } from './ScreenBoundary'
import { ScreenLoading, TopProgress } from './TopProgress'
import { SuspendedBanner } from './SuspendedBanner'
import { screenOf } from './useScreens'
import { useShortcuts } from './useShortcuts'

// Opened on demand: not in what the first screen downloads.
const CommandPalette = lazyNamed(() => import('./CommandPalette'), 'CommandPalette')
const MoreSheet = lazyNamed(() => import('./MoreSheet'), 'MoreSheet')
const ShortcutsDialog = lazyNamed(() => import('./ShortcutsDialog'), 'ShortcutsDialog')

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
  const [helpOpen, setHelpOpen] = useState(false)
  const { me } = useAuth()
  const palette = useOpenedOnce(paletteOpen)
  const more = useOpenedOnce(moreOpen)
  const help = useOpenedOnce(helpOpen)
  const screen = screenOf(pathname)
  useDocumentTitle(screen ? t(screen.label) : null, me.tenant.name)
  useThemedFavicon()
  useShortcuts({ onPalette: () => setPaletteOpen((open) => !open), onHelp: () => setHelpOpen(true) })

  return (
    <div className="flex min-h-dvh">
      <TopProgress />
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
                <Suspense fallback={<ScreenLoading />}>
                  <Outlet />
                </Suspense>
              </motion.div>
            </ScreenBoundary>
          </div>
        </main>
      </div>

      {!desktop && <BottomNav onMore={() => setMoreOpen(true)} />}
      {/* Each in its own boundary: the first opening of one does not blank another. */}
      {!desktop && more && (
        <Deferred>
          <MoreSheet open={moreOpen} onOpenChange={setMoreOpen} />
        </Deferred>
      )}
      {palette && (
        <Deferred>
          <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onShortcuts={() => setHelpOpen(true)} />
        </Deferred>
      )}
      {help && (
        <Deferred>
          <ShortcutsDialog open={helpOpen} onOpenChange={setHelpOpen} />
        </Deferred>
      )}
    </div>
  )
}
