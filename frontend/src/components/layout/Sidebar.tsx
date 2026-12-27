import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'

import { canAny, useAuth } from '@/lib/session'
import { cn } from '@/lib/utils'

import { screens } from './screens'

/** A column beside the page; a scrolling row above it on a narrow screen. */
export function Sidebar() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const allowed = Object.values(screens).filter(
    (screen) => screen.permission === null || canAny(can, screen.permission),
  )

  return (
    <nav
      aria-label={t('nav.label')}
      className="flex shrink-0 gap-1 overflow-x-auto border-b bg-card p-2 md:w-56 md:flex-col md:border-e md:border-b-0"
    >
      {allowed.map(({ path, label, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          end={path === '/'}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-2 rounded-md px-3 py-2 text-sm whitespace-nowrap hover:bg-accent',
              isActive && 'bg-accent font-semibold text-primary',
            )
          }
        >
          <Icon aria-hidden className="size-4 shrink-0" />
          {t(label)}
        </NavLink>
      ))}
    </nav>
  )
}
