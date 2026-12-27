import { ChevronDownIcon, LogOutIcon, MoonIcon, SettingsIcon, SunIcon, UserIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/lib/session'
import { toggleTheme, useTheme } from '@/lib/theme'
import { useLogout } from '@/lib/useSignOut'

import { Avatar } from './Avatar'
import { screens } from './screens'

export function UserMenu() {
  const { t } = useTranslation()
  const { me } = useAuth()
  const logout = useLogout()
  const light = useTheme() === 'light'

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${me.name} · ${t('shell.account')}`}
        className="flex h-10 items-center gap-2.5 rounded-xl p-1 pe-2 transition-colors outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring data-[state=open]:bg-muted"
      >
        <Avatar name={me.name} />
        <span className="hidden min-w-0 text-start leading-tight md:block">
          <span className="block max-w-36 truncate text-sm font-semibold">{me.name}</span>
          <span className="block max-w-36 truncate text-xs text-muted-foreground">{me.role.name}</span>
        </span>
        <ChevronDownIcon aria-hidden className="hidden size-4 text-muted-foreground md:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <div className="flex items-center gap-3 px-2.5 py-2.5">
          <Avatar name={me.name} className="size-10 text-base" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-bold">{me.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {me.role.name} · {me.tenant.name}
            </p>
          </div>
        </div>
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
        <DropdownMenuItem onSelect={toggleTheme}>
          {light ? <MoonIcon aria-hidden /> : <SunIcon aria-hidden />}
          {light ? t('shell.toDark') : t('shell.toLight')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" disabled={logout.isPending} onSelect={() => logout.mutate()}>
          <LogOutIcon aria-hidden className="rtl:rotate-180" />
          {t('auth.signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
