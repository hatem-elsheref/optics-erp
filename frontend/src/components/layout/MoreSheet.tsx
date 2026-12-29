import { LanguagesIcon, LogOutIcon, MoonIcon, SunIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'

import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { toggleTheme, useTheme } from '@/lib/theme'
import { useLanguageSwitch } from '@/lib/useLanguageSwitch'
import { useLogout } from '@/lib/useSignOut'
import { cn } from '@/lib/utils'

import { BranchSwitcher } from './BranchSwitcher'
import { useNavEnd, usePrimaryScreens } from './useScreens'

type Props = { open: boolean; onOpenChange: (open: boolean) => void }

/** "More" on a phone or tablet: the active branch first, the screens the bar has no room for, theme, language, sign-out. */
export function MoreSheet({ open, onOpenChange }: Props) {
  const { t } = useTranslation()
  const { rest } = usePrimaryScreens()
  const navEnd = useNavEnd()
  const light = useTheme() === 'light'
  const language = useLanguageSwitch()
  const logout = useLogout()
  const close = () => onOpenChange(false)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        className="side gap-4 px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        <span aria-hidden className="mx-auto h-1 w-10 shrink-0 rounded-full bg-border" />
        <SheetTitle className="sr-only">{t('shell.more')}</SheetTitle>
        <BranchSwitcher />
        <nav aria-label={t('shell.more')}>
          <ul className="grid grid-cols-3 gap-2.5">
            {rest.map(({ path, label, icon: Icon }) => (
              <li key={path}>
                <NavLink
                  to={path}
                  end={navEnd(path)}
                  onClick={close}
                  className={({ isActive }) =>
                    cn(
                      'flex aspect-[1.1] flex-col items-center justify-center gap-2 rounded-2xl border px-1.5 text-center text-sm leading-tight font-medium transition active:scale-95',
                      isActive ? 'border-primary/40 bg-primary/10 text-primary' : 'bg-background/50',
                    )
                  }
                >
                  <Icon aria-hidden className="size-5" strokeWidth={1.9} />
                  <span className="line-clamp-2">{t(label)}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={toggleTheme}>
            {light ? <MoonIcon aria-hidden /> : <SunIcon aria-hidden />}
            {light ? t('shell.toDark') : t('shell.toLight')}
          </Button>
          <Button
            variant="outline"
            disabled={language.pending}
            onClick={() => language.change(language.language === 'ar' ? 'en' : 'ar')}
          >
            <LanguagesIcon aria-hidden />
            {t('common.language')}
          </Button>
        </div>
        <Button variant="destructive-ghost" disabled={logout.isPending} onClick={() => logout.mutate()}>
          <LogOutIcon aria-hidden className="rtl:rotate-180" />
          {t('auth.signOut')}
        </Button>
      </SheetContent>
    </Sheet>
  )
}
