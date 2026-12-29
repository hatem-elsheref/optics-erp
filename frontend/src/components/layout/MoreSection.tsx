import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'

import { cn } from '@/lib/utils'

import type { NavGroup } from './navGroups'
import { useNavEnd, type Screen } from './useScreens'

type Props = { group?: NavGroup; screens: Screen[]; onPick: () => void }

/** One block of "more": a small group title (none for screens on their own) over a grid of tiles. */
export function MoreSection({ group, screens, onPick }: Props) {
  const { t } = useTranslation()
  const navEnd = useNavEnd()
  const titleId = useId()

  return (
    <section className="flex flex-col gap-2">
      {group && (
        <h3 id={titleId} className="px-1 text-xs font-medium text-muted-foreground">
          {t(group.label)}
        </h3>
      )}
      <ul aria-labelledby={group ? titleId : undefined} className="grid grid-cols-3 gap-2.5">
        {screens.map(({ path, label, icon: Icon }) => (
          <li key={path}>
            <NavLink
              to={path}
              end={navEnd(path)}
              onClick={onPick}
              className={({ isActive }) =>
                cn(
                  'flex h-19 flex-col items-center justify-center gap-1.5 rounded-2xl border px-1.5 text-center text-sm leading-tight font-medium transition active:scale-95',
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
    </section>
  )
}
