import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'

import { Hint } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

import { navRow } from './navRow'
import { useNavEnd, type Screen } from './useScreens'

/** A screen on its own: icon and name; in the rail the icon alone, its name kept for screen readers and in a hint. */
export function NavItem({ screen, collapsed }: { screen: Screen; collapsed: boolean }) {
  const { t, i18n } = useTranslation()
  const navEnd = useNavEnd()
  const { path, label, icon: Icon } = screen

  return (
    <li>
      <Hint label={t(label)} side={i18n.dir() === 'rtl' ? 'left' : 'right'} disabled={!collapsed}>
        <NavLink
          to={path}
          end={navEnd(path)}
          className={cn(
            navRow,
            'aria-[current=page]:bg-(--side-active) aria-[current=page]:text-(--side-active-ink)',
            collapsed && 'justify-center px-0',
          )}
        >
          <Icon aria-hidden className="size-[19px] shrink-0" strokeWidth={1.9} />
          <span className={cn('truncate', collapsed && 'sr-only')}>{t(label)}</span>
        </NavLink>
      </Hint>
    </li>
  )
}

/** A screen inside an open group: name only, on the group's guide line, which turns accent beside the current page. */
export function SubNavItem({ screen }: { screen: Screen }) {
  const { t } = useTranslation()
  const navEnd = useNavEnd()

  return (
    <li>
      <NavLink
        to={screen.path}
        end={navEnd(screen.path)}
        className={cn(
          'relative flex h-9 items-center rounded-lg px-3 text-sm font-medium transition-colors duration-150',
          'text-(--side-muted) hover:bg-(--side-hover) hover:text-(--side-ink)',
          'aria-[current=page]:bg-(--side-active) aria-[current=page]:text-(--side-active-ink)',
          'before:absolute before:inset-y-2 before:-start-[11.5px] before:w-0.5 before:rounded-full',
          'aria-[current=page]:before:bg-(--side-active-ink)',
        )}
      >
        <span className="truncate">{t(screen.label)}</span>
      </NavLink>
    </li>
  )
}
