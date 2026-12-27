import { PanelLeftCloseIcon, PanelLeftOpenIcon, PanelRightCloseIcon, PanelRightOpenIcon, XIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'

import { Button } from '@/components/ui/button'
import { Hint } from '@/components/ui/tooltip'
import { useAuth } from '@/lib/session'
import { cn } from '@/lib/utils'

import { BranchSwitcher } from './BranchSwitcher'
import { BrandMark } from './BrandMark'
import { useScreens } from './useScreens'

type SidebarProps = {
  /** The icon rail (desktop, folded). */
  collapsed?: boolean
  /** Shows the fold button. Off inside the phone sheet. */
  onToggleCollapsed?: () => void
  /** After a link is chosen, so the phone sheet can close. */
  onNavigate?: () => void
  /** A close button in the brand row: the phone sheet only. */
  onClose?: () => void
}

/**
 * A 64px brand row, 42px links with their icon, and the branch card pinned at the foot. Colours come from the
 * .side look (index.css), so the markup never changes between looks.
 */
export function Sidebar({ collapsed = false, onToggleCollapsed, onNavigate, onClose }: SidebarProps) {
  const { t, i18n } = useTranslation()
  const { me } = useAuth()
  const screens = useScreens()
  const rtl = i18n.dir() === 'rtl'
  const tipSide = rtl ? 'left' : 'right'
  const Fold = collapsed
    ? rtl
      ? PanelRightOpenIcon
      : PanelLeftOpenIcon
    : rtl
      ? PanelRightCloseIcon
      : PanelLeftCloseIcon
  const foldLabel = collapsed ? t('shell.expand') : t('shell.collapse')

  return (
    <div data-look="default" className="side flex h-full flex-col">
      <div
        className={cn(
          'flex h-16 shrink-0 items-center gap-2.5 border-b border-(--side-hair) px-4',
          collapsed && 'justify-center px-0',
        )}
      >
        <BrandMark />
        <span className={cn('min-w-0 flex-1 leading-tight', collapsed && 'sr-only')}>
          <span className="block truncate text-lg font-extrabold tracking-tight">{t('app.name')}</span>
          <span className="block truncate text-xs text-(--side-muted)">{me.tenant.name}</span>
        </span>
        {onClose && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={t('common.close')}
            className="text-(--side-muted)"
          >
            <XIcon aria-hidden />
          </Button>
        )}
      </div>

      <nav aria-label={t('nav.label')} className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <ul className="flex flex-col gap-1">
          {screens.map(({ path, label, icon: Icon }) => (
            <li key={path}>
              <Hint label={t(label)} side={tipSide} disabled={!collapsed}>
                <NavLink
                  to={path}
                  end={path === '/'}
                  onClick={onNavigate}
                  className={cn(
                    'group relative flex h-[42px] items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors duration-150',
                    'text-(--side-muted) hover:bg-(--side-hover) hover:text-(--side-ink)',
                    'aria-[current=page]:bg-(--side-active) aria-[current=page]:text-(--side-active-ink)',
                    collapsed && 'justify-center px-0',
                  )}
                >
                  <Icon aria-hidden className="size-[19px] shrink-0" strokeWidth={1.9} />
                  <span className={cn('truncate', collapsed && 'sr-only')}>{t(label)}</span>
                </NavLink>
              </Hint>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex flex-col gap-2 border-t border-(--side-hair) p-3">
        <BranchSwitcher collapsed={collapsed} />
        {onToggleCollapsed && (
          <Hint label={foldLabel} side={tipSide} disabled={!collapsed}>
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-expanded={!collapsed}
              aria-label={foldLabel}
              className={cn(
                'flex h-9 w-full items-center gap-3 rounded-lg px-3 text-sm font-semibold text-(--side-muted) transition-colors hover:bg-(--side-hover) hover:text-(--side-ink)',
                collapsed && 'justify-center px-0',
              )}
            >
              <Fold aria-hidden className="size-[18px] shrink-0" strokeWidth={1.9} />
              <span className={cn(collapsed && 'sr-only')}>{t('shell.collapse')}</span>
            </button>
          </Hint>
        )}
      </div>
    </div>
  )
}
