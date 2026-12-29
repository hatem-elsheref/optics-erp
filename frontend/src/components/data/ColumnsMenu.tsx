import type { RowData } from '@tanstack/react-table'
import { Columns3Icon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Hint } from '@/components/ui/tooltip'
import { useMediaQuery } from '@/lib/useMediaQuery'

import type { ColumnsState } from './columns'

/**
 * Which columns the table shows, kept per table in this browser. The lead column and the actions always show. Not on
 * a phone (under 768px), where the rows are cards and have no columns.
 */
export function ColumnsMenu<Row extends RowData>({ columns }: { columns: ColumnsState<Row> }) {
  const { t } = useTranslation()
  const phone = useMediaQuery('(max-width: 767px)')
  if (columns.hideable.length === 0 || phone) return null

  return (
    <DropdownMenu>
      <Hint label={t('list.columns')}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label={t('list.columns')} className="relative">
            <Columns3Icon aria-hidden />
            {columns.changed && (
              <span aria-hidden className="absolute end-1.5 top-1.5 size-1.5 rounded-full bg-primary" />
            )}
          </Button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>{t('list.showColumns')}</DropdownMenuLabel>
        {columns.hideable.map((column) => (
          <DropdownMenuCheckboxItem
            key={column.id}
            checked={columns.isShown(column.id)}
            onCheckedChange={() => columns.toggle(column.id)}
            // A tick keeps the menu open, so several can be changed in one go.
            onSelect={(event) => event.preventDefault()}
          >
            {column.header}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={!columns.changed} onSelect={columns.reset}>
          {t('list.resetColumns')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
