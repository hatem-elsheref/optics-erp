import { useTranslation } from 'react-i18next'

import { useAppearance } from '@/lib/appearance'

import { NavGroupRail } from './NavGroupRail'
import { NavGroupSection } from './NavGroupSection'
import { NavItem } from './NavItem'
import { useNavMenu } from './useNavMenu'

/** The menu: screens alone and groups (`navGroups.ts`), then what is pinned at the foot (settings). */
export function SideNav({ collapsed }: { collapsed: boolean }) {
  const { t } = useTranslation()
  const { entries, foot } = useNavMenu()
  const { sideMode } = useAppearance()

  return (
    <nav aria-label={t('nav.label')} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-4">
      <ul className="flex flex-col gap-1">
        {entries.map((entry) => {
          if (entry.kind === 'link')
            return <NavItem key={entry.screen.path} screen={entry.screen} collapsed={collapsed} />
          if (collapsed) return <NavGroupRail key={entry.key} group={entry} panel={sideMode !== 'hover'} />
          return <NavGroupSection key={entry.key} group={entry} />
        })}
      </ul>
      {foot.length > 0 && (
        <ul className="mt-auto flex flex-col gap-1 pt-4">
          {foot.map((screen) => (
            <NavItem key={screen.path} screen={screen} collapsed={collapsed} />
          ))}
        </ul>
      )}
    </nav>
  )
}
