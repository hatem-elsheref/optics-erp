import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { TableHead } from '@/components/ui/table'
import { cn } from '@/lib/utils'

type Props = {
  /** The API's sort field (`name`); `-name` is the same, descending. */
  field: string
  /** The list's sort now, or '' for the API's default. */
  sort: string
  /** The API's default, so its column shows as sorted when nothing is set. */
  fallback: string
  onSort: (field: string) => void
  numeric?: boolean
  className?: string
  children: ReactNode
}

const sortDirection = (field: string, sort: string, fallback: string) => {
  const active = sort || fallback
  return active === field ? 'ascending' : active === `-${field}` ? 'descending' : 'none'
}

/** A column header that sorts the list: click to sort by it, again to turn it around. Says so with `aria-sort`. */
export function SortableHead({ field, sort, fallback, onSort, numeric, className, children }: Props) {
  const { t } = useTranslation()
  const direction = sortDirection(field, sort, fallback)
  const Icon = direction === 'ascending' ? ArrowUpIcon : direction === 'descending' ? ArrowDownIcon : ChevronsUpDownIcon

  return (
    <TableHead aria-sort={direction} numeric={numeric} className={cn('px-2', className)}>
      <button
        type="button"
        onClick={() => onSort(field)}
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded-md px-2 font-medium transition-colors hover:bg-accent/60 hover:text-foreground',
          direction !== 'none' && 'text-foreground',
          numeric && 'flex-row-reverse',
        )}
      >
        {children}
        <Icon aria-hidden className={cn('size-3.5', direction === 'none' && 'opacity-50')} />
        <span className="sr-only">{t('list.sortBy')}</span>
      </button>
    </TableHead>
  )
}
