import { MenuIcon, SearchIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/command'

import { AlertsBell } from './AlertsBell'
import { Breadcrumb } from './Breadcrumb'
import { LanguageToggle } from './LanguageToggle'
import { ThemeToggle } from './ThemeToggle'
import { UserMenu } from './UserMenu'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)

type HeaderProps = {
  /** The phone menu button; left out on desktop, where the sidebar is always there. */
  onOpenMenu?: () => void
  onOpenPalette: () => void
}

export function Header({ onOpenMenu, onOpenPalette }: HeaderProps) {
  const { t } = useTranslation()

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b bg-card px-3 sm:gap-3 sm:px-5 lg:px-7">
      {onOpenMenu && (
        <Button variant="ghost" size="icon" onClick={onOpenMenu} aria-label={t('shell.openMenu')}>
          <MenuIcon aria-hidden />
        </Button>
      )}

      <div className="min-w-0 flex-1 md:flex-none md:basis-56 xl:basis-72">
        <Breadcrumb />
      </div>

      <div className="hidden min-w-0 flex-1 justify-center md:flex">
        <button
          type="button"
          onClick={onOpenPalette}
          aria-keyshortcuts="Control+K Meta+K"
          className="flex h-10 w-full max-w-md min-w-0 items-center justify-between gap-3 rounded-lg border bg-muted/60 px-3.5 text-sm text-muted-foreground transition-colors hover:border-input hover:bg-muted hover:text-foreground light:bg-muted/70"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <SearchIcon aria-hidden className="size-4 shrink-0" />
            <span className="truncate">{t('shell.search')}</span>
          </span>
          <span aria-hidden dir="ltr" className="flex shrink-0 items-center gap-1">
            <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={onOpenPalette}
          aria-label={t('shell.search')}
        >
          <SearchIcon aria-hidden />
        </Button>
        <AlertsBell />
        <ThemeToggle className="max-sm:hidden" />
        <LanguageToggle className="max-sm:hidden" />
        <span aria-hidden className="mx-1.5 hidden h-7 w-px bg-border sm:block" />
        <UserMenu />
      </div>
    </header>
  )
}
