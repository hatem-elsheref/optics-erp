import { LanguagesIcon, LogOutIcon, MoonIcon, SunIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { toggleTheme, useTheme } from '@/lib/theme'
import { useLanguageSwitch } from '@/lib/useLanguageSwitch'
import { useLogout } from '@/lib/useSignOut'

import { BranchSwitcher } from './BranchSwitcher'
import { MoreSection } from './MoreSection'
import { sectionsOf } from './useNavMenu'
import { usePrimaryScreens } from './useScreens'

type Props = { open: boolean; onOpenChange: (open: boolean) => void }

/** "More" on a phone or tablet: the active branch first, the screens the bar has no room for, theme, language, sign-out. */
export function MoreSheet({ open, onOpenChange }: Props) {
  const { t } = useTranslation()
  const { rest } = usePrimaryScreens()
  const light = useTheme() === 'light'
  const language = useLanguageSwitch()
  const logout = useLogout()
  const close = () => onOpenChange(false)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        className="side gap-4 overflow-y-auto overscroll-contain px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        <span aria-hidden className="mx-auto h-1 w-10 shrink-0 rounded-full bg-border" />
        <SheetTitle className="sr-only">{t('shell.more')}</SheetTitle>
        <BranchSwitcher />
        <nav aria-label={t('shell.more')} className="flex flex-col gap-4">
          {sectionsOf(rest).map(({ group, screens }) => (
            <MoreSection key={group?.key ?? 'alone'} group={group} screens={screens} onPick={close} />
          ))}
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
