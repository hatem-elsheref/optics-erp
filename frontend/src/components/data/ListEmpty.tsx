import { SearchXIcon, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'

type Props = {
  /** The list is narrowed by a search or filter: say "no results", not "nothing yet". */
  filtered: boolean
  onClear: () => void
  icon: LucideIcon
  /** "Nothing yet" in this screen's words. */
  title: string
  description?: string
  /** The way forward when there is nothing yet: usually the screen's primary action. */
  action?: ReactNode
}

/** A list with no rows: nothing yet (with the primary action), or nothing for these filters (with "clear"). */
export function ListEmpty({ filtered, onClear, icon, title, description, action }: Props) {
  const { t } = useTranslation()
  if (filtered) {
    return (
      <EmptyState
        icon={SearchXIcon}
        title={t('list.noResults')}
        description={t('list.noResultsHint')}
        action={
          <Button variant="outline" onClick={onClear}>
            {t('list.clearFilters')}
          </Button>
        }
      />
    )
  }
  return <EmptyState icon={icon} title={title} description={description} action={action} />
}
