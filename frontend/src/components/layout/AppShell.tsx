import { VisuallyHidden } from 'radix-ui'
import { Suspense, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router'

import { Loader } from '@/components/Loader'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { useStoredFlag } from '@/lib/storedFlag'
import { useDesktop } from '@/lib/useMediaQuery'
import { cn } from '@/lib/utils'

import { BottomNav } from './BottomNav'
import { CommandPalette } from './CommandPalette'
import { Header } from './Header'
import { MoreSheet } from './MoreSheet'
import { ScreenBoundary } from './ScreenBoundary'
import { Sidebar } from './Sidebar'
import { SuspendedBanner } from './SuspendedBanner'

/** The folded sidebar is a choice of this browser. */
export const RAIL_KEY = 'optics.sidebar.rail'

/**
 * Layout route around every signed-in screen. Desktop: the sidebar beside the page. Phone and tablet (< lg): the
 * sidebar is a sheet from the start edge, with a bottom bar and a "more" sheet. A screen renders into `<main>`.
 */
export function AppShell() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const desktop = useDesktop()
  const [rail, setRail] = useStoredFlag(RAIL_KEY)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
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
        className="sr-only z-50 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:start-3 focus:top-3"
      >
        {t('shell.skip')}
      </a>

      {desktop ? (
        <aside
          className={cn(
            'sticky top-0 h-dvh shrink-0 overflow-hidden border-e bg-sidebar transition-[width] duration-200 ease-out print:hidden',
            rail ? 'w-[72px]' : 'w-64',
          )}
        >
          <Sidebar collapsed={rail} onToggleCollapsed={() => setRail(!rail)} />
        </aside>
      ) : (
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetContent side="start" aria-describedby={undefined} className="bg-sidebar">
            <VisuallyHidden.Root>
              <SheetTitle>{t('nav.label')}</SheetTitle>
            </VisuallyHidden.Root>
            <Sidebar onNavigate={() => setMenuOpen(false)} onClose={() => setMenuOpen(false)} />
          </SheetContent>
        </Sheet>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <SuspendedBanner />
        <Header onOpenMenu={desktop ? undefined : () => setMenuOpen(true)} onOpenPalette={() => setPaletteOpen(true)} />
        <main
          id="main"
          tabIndex={-1}
          className="flex-1 px-4 pt-6 pb-[calc(var(--tabbar-h)+1.5rem)] outline-none sm:px-6 lg:px-8 lg:pt-7"
        >
          <div className="mx-auto w-full max-w-[1440px]">
            <ScreenBoundary key={pathname}>
              <Suspense fallback={<Loader size="sm" />}>
                <Outlet />
              </Suspense>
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
