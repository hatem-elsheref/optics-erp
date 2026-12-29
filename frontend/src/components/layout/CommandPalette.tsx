import {
  CheckIcon,
  CornerDownLeftIcon,
  KeyboardIcon,
  LanguagesIcon,
  LogOutIcon,
  MoonIcon,
  StoreIcon,
  SunIcon,
} from 'lucide-react'
import { Dialog as DialogPrimitive, VisuallyHidden } from 'radix-ui'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { DialogOverlay } from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { useAuth } from '@/lib/session'
import { toggleTheme, useTheme } from '@/lib/theme'
import { useLanguageSwitch } from '@/lib/useLanguageSwitch'
import { useLogout } from '@/lib/useSignOut'

import { PaletteCustomers } from './PaletteCustomers'
import { chordFor } from './shortcuts'
import { useScreens } from './useScreens'

type Props = { open: boolean; onOpenChange: (open: boolean) => void; onShortcuts?: () => void }

/** Ctrl/⌘+K: every screen this person can open, the branch switch, theme, language and sign-out. Keyboard first. */
export function CommandPalette({ open, onOpenChange, onShortcuts }: Props) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const screens = useScreens()
  const { me, activeBranch, switchBranch } = useAuth()
  const light = useTheme() === 'light'
  const language = useLanguageSwitch()
  const logout = useLogout()
  const [search, setSearch] = useState('')

  const run = (action: () => void) => {
    setSearch('')
    onOpenChange(false)
    action()
  }

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) setSearch('')
        onOpenChange(next)
      }}
    >
      <DialogPrimitive.Portal>
        <DialogOverlay />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 top-[12dvh] z-50 mx-auto w-[min(40rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-[var(--shadow-dialog)] outline-none data-[state=open]:animate-[pop-in_160ms_cubic-bezier(0.22,1,0.36,1)] data-[state=closed]:animate-[pop-out_100ms_ease-in]"
        >
          <VisuallyHidden.Root>
            <DialogPrimitive.Title>{t('command.title')}</DialogPrimitive.Title>
          </VisuallyHidden.Root>
          <Command loop>
            <CommandInput
              value={search}
              onValueChange={setSearch}
              placeholder={t('command.placeholder')}
              aria-label={t('command.placeholder')}
            />
            <CommandList>
              <CommandEmpty>{t('command.empty')}</CommandEmpty>

              <CommandGroup heading={t('command.navigate')}>
                {screens.map(({ path, label, icon: Icon }) => (
                  <CommandItem
                    key={path}
                    value={`nav ${path} ${t(label)}`}
                    keywords={[t(label), path]}
                    onSelect={() => run(() => void navigate(path))}
                  >
                    <Icon aria-hidden />
                    <span className="flex-1">{t(label)}</span>
                    {chordFor(path) && (
                      <span className="flex items-center gap-1" dir="ltr" aria-hidden>
                        <Kbd>G</Kbd>
                        <Kbd>{chordFor(path)}</Kbd>
                      </span>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>

              <PaletteCustomers search={search} run={run} />

              {me.branches.length > 1 && (
                <CommandGroup heading={t('command.branches')}>
                  {me.branches.map((branch) => {
                    const current = branch.id === activeBranch?.id
                    return (
                      <CommandItem
                        key={branch.id}
                        value={`branch ${branch.id} ${branch.name}`}
                        keywords={[branch.name, branch.code]}
                        onSelect={() => run(() => switchBranch(branch.id))}
                      >
                        <StoreIcon aria-hidden />
                        <span className="flex-1">{branch.name}</span>
                        {current && (
                          <span className="flex items-center gap-1 text-xs font-medium text-primary">
                            <CheckIcon aria-hidden className="!text-primary" />
                            {t('command.current')}
                          </span>
                        )}
                      </CommandItem>
                    )
                  })}
                </CommandGroup>
              )}

              <CommandGroup heading={t('command.preferences')}>
                <CommandItem
                  value={`pref theme ${t('shell.toLight')} ${t('shell.toDark')}`}
                  onSelect={() => run(toggleTheme)}
                >
                  {light ? <MoonIcon aria-hidden /> : <SunIcon aria-hidden />}
                  {light ? t('shell.toDark') : t('shell.toLight')}
                </CommandItem>
                <CommandItem
                  value={`pref language ${t('command.toggleLanguage')}`}
                  keywords={['language', 'English', 'العربية']}
                  disabled={language.pending}
                  onSelect={() => run(() => language.change(language.language === 'ar' ? 'en' : 'ar'))}
                >
                  <LanguagesIcon aria-hidden />
                  {t('command.toggleLanguage')}
                </CommandItem>
                {onShortcuts && (
                  <CommandItem value={`pref shortcuts ${t('shortcuts.title')}`} onSelect={() => run(onShortcuts)}>
                    <KeyboardIcon aria-hidden />
                    <span className="flex-1">{t('shortcuts.title')}</span>
                    <Kbd aria-hidden>?</Kbd>
                  </CommandItem>
                )}
              </CommandGroup>

              <CommandGroup heading={t('command.account')}>
                <CommandItem
                  value={`account signout ${t('auth.signOut')}`}
                  disabled={logout.isPending}
                  onSelect={() => run(() => logout.mutate())}
                >
                  <LogOutIcon aria-hidden className="rtl:rotate-180" />
                  {t('auth.signOut')}
                </CommandItem>
              </CommandGroup>
            </CommandList>

            <div className="flex items-center gap-4 border-t px-4 py-2.5 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd>
                {t('command.move')}
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd>
                  <CornerDownLeftIcon aria-hidden className="size-3" />
                </Kbd>
                {t('command.select')}
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd>Esc</Kbd>
                {t('command.close')}
              </span>
            </div>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
