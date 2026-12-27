import { FilterXIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Props = {
  /** Search and filters, start side. */
  children: ReactNode
  /** Shows "clear filters" when something is set. */
  filtered?: boolean
  onClear?: () => void
  /** End side: export and the like. */
  end?: ReactNode
  /** Names the group for screen readers. */
  label: string
  className?: string
}

/** The bar above a list: search, filters, "clear filters" while any is set, and the list's own actions. */
export function Toolbar({ children, filtered, onClear, end, label, className }: Props) {
  const { t } = useTranslation()
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <fieldset className="flex min-w-0 flex-1 flex-wrap items-center gap-2 max-sm:basis-full">
        <legend className="sr-only">{label}</legend>
        {children}
        {filtered && onClear && (
          <Button variant="ghost" size="sm" onClick={onClear} className="h-9">
            <FilterXIcon aria-hidden />
            {t('list.clearFilters')}
          </Button>
        )}
      </fieldset>
      {end && <div className="flex shrink-0 items-center gap-2 max-sm:ms-auto">{end}</div>}
    </div>
  )
}
