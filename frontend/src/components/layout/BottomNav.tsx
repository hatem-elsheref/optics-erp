import { MenuIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'

import { cn } from '@/lib/utils'

import { useNavEnd, usePrimaryScreens } from './useScreens'

/** The phone's navigation, fixed at the bottom, clear of the iPhone home bar. */
export function BottomNav({ onMore }: { onMore: () => void }) {
  const { t } = useTranslation()
  const { primary } = usePrimaryScreens()
  const navEnd = useNavEnd()
  const item =
    'flex h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[0.6875rem] font-medium transition-colors active:scale-95'

  return (
    <nav
      aria-label={t('shell.quickNav')}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] print:hidden"
    >
      <ul className="mx-auto flex max-w-lg items-stretch gap-1 px-2 py-1">
        {primary.map(({ path, label, icon: Icon }) => (
          <li key={path} className="flex flex-1">
            <NavLink
              to={path}
              end={navEnd(path)}
              className={({ isActive }) =>
                cn(item, isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground')
              }
            >
              <Icon aria-hidden className="size-[22px]" strokeWidth={1.9} />
              <span className="max-w-full truncate px-1">{t(label)}</span>
            </NavLink>
          </li>
        ))}
        <li className="flex flex-1">
          <button type="button" onClick={onMore} className={cn(item, 'text-muted-foreground hover:text-foreground')}>
            <MenuIcon aria-hidden className="size-[22px]" strokeWidth={1.9} />
            {t('shell.more')}
          </button>
        </li>
      </ul>
    </nav>
  )
}
