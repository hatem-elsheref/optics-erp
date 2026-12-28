import {
  ChevronDownIcon,
  KeyboardIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  SettingsIcon,
  StoreIcon,
  SunIcon,
  UserIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/lib/session'
import { Kbd } from '@/components/ui/command'
import { setAppearance, useAppearance, type Mode } from '@/lib/appearance'
import { useLogout } from '@/lib/useSignOut'
import { roleLabel } from '@/lib/roles'

import { Avatar } from './Avatar'
import { screens } from './screens'
import { openShortcuts } from './shortcuts'

const MODES: {
  mode: Mode
  icon: typeof SunIcon
  label: 'settings.mode.light' | 'settings.mode.dark' | 'settings.mode.system'
}[] = [
  { mode: 'light', icon: SunIcon, label: 'settings.mode.light' },
  { mode: 'dark', icon: MoonIcon, label: 'settings.mode.dark' },
  { mode: 'system', icon: MonitorIcon, label: 'settings.mode.system' },
]

export function UserMenu() {
  const { t } = useTranslation()
  const { me, activeBranch } = useAuth()
  const logout = useLogout()
  const { mode } = useAppearance()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${me.name} · ${t('shell.account')}`}
        className="flex h-10 items-center gap-2.5 rounded-xl p-1 pe-2 transition-colors outline-none hover:bg-muted data-[state=open]:bg-muted"
      >
        <Avatar name={me.name} />
        <span className="hidden min-w-0 text-start leading-tight md:block">
          <span className="block max-w-36 truncate text-sm font-medium">{me.name}</span>
          <span className="block max-w-36 truncate text-xs text-muted-foreground">{roleLabel(me.role, t)}</span>
        </span>
        <ChevronDownIcon aria-hidden className="hidden size-4 text-muted-foreground md:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <div className="flex items-center gap-3 px-2.5 py-2.5">
          <Avatar name={me.name} className="size-10 text-base" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-bold">{me.name}</p>
            <p className="truncate text-xs text-muted-foreground">{roleLabel(me.role, t)}</p>
          </div>
        </div>
        <p className="mx-1 mb-1 flex items-center gap-2 rounded-lg bg-muted/60 px-2.5 py-2 text-xs text-muted-foreground">
          <StoreIcon aria-hidden className="size-3.5 shrink-0" />
          <span className="min-w-0 truncate">
            <bdi className="font-medium text-foreground">{me.tenant.name}</bdi>
            {activeBranch && (
              <>
                {' · '}
                <bdi>{activeBranch.name}</bdi>
              </>
            )}
          </span>
        </p>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to={screens.profile.path}>
            <UserIcon aria-hidden />
            {t(screens.profile.label)}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to={screens.settings.path}>
            <SettingsIcon aria-hidden />
            {t(screens.settings.label)}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={openShortcuts}>
          <KeyboardIcon aria-hidden />
          <span className="flex-1">{t('shortcuts.title')}</span>
          <Kbd aria-hidden>?</Kbd>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {/* Theme in one press: light, dark or as the device is. */}
        <DropdownMenuRadioGroup
          aria-label={t('settings.mode.title')}
          value={mode}
          onValueChange={(value) => setAppearance({ mode: value as Mode })}
          className="grid grid-cols-3 gap-1 p-1"
        >
          {MODES.map(({ mode: value, icon: Icon, label }) => (
            <DropdownMenuRadioItem
              key={value}
              tile
              value={value}
              onSelect={(event) => event.preventDefault()}
              className="flex-col gap-1 py-2 text-xs data-[state=checked]:bg-primary/10 data-[state=checked]:text-primary"
            >
              <Icon aria-hidden />
              {t(label)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" disabled={logout.isPending} onSelect={() => logout.mutate()}>
          <LogOutIcon aria-hidden className="rtl:rotate-180" />
          {t('auth.signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
