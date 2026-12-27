import { FlexRender, type RowData } from '@tanstack/react-table'
import { motion } from 'motion/react'
import { useState, type KeyboardEvent, type ReactNode } from 'react'

import { TableCell, TableHead } from '@/components/ui/table'
import { rowEnter } from '@/lib/motion'
import { nextSort } from '@/lib/useListParams'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { cn } from '@/lib/utils'

import type { ColumnsState } from './columns'
import { DataCards } from './DataCards'
import { StaleBar, TableFooter } from './TableChrome'
import { SortableHead } from './SortableHead'

export type DataTableProps<Row extends RowData> = {
  columns: ColumnsState<Row>
  /** Names the table for screen readers. */
  label: string
  /** The list's sort (from the URL) and the API's default; with `onSort`, `sort` columns take header clicks. */
  sort?: string
  sortFallback?: string
  onSort?: (sort: string) => void
  /** The rows are the last request's while the next is read: they dim. */
  stale?: boolean
  /** Enter on a focused row (edit, open). The row is the opener the dialog gives the focus back to. */
  onRowEnter?: (row: Row, opener: HTMLElement) => void
  /** The row whose details are open beside the list. */
  activeId?: string
  /** On a phone (< 768px) each row becomes a card; without it the table keeps its columns and scrolls. */
  cards?: boolean
  /** Drawn inside the card under a hairline: the list's pager (`<ListPager … />`). */
  footer?: ReactNode
}

const hideClass = { sm: 'max-sm:hidden', md: 'max-md:hidden', lg: 'max-lg:hidden', xl: 'max-xl:hidden' } as const

/**
 * The app's one list table (TanStack Table): server-sorted headers with `aria-sort`, columns that can be switched off,
 * a header that sticks under the app bar, rows that are focusable and open on Enter, and a soft entrance on the
 * first load. Density comes from the appearance store through `--row-h` / `--head-h`.
 */
export function DataTable<Row extends RowData>(props: DataTableProps<Row>) {
  const { columns, label, sort = '', sortFallback = '', onSort, stale, onRowEnter, activeId, cards, footer } = props
  const phone = useMediaQuery('(max-width: 767px)')
  // The rows of the first load rise in; later pages and searches swap in place.
  const [entering] = useState(() => new Set(columns.table.getRowModel().rows.map((row) => row.id)))

  if (cards && phone) return <DataCards {...props} entering={entering} />

  const { table } = columns
  const rows = table.getRowModel().rows
  const enter = (row: Row) => (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (onRowEnter && event.key === 'Enter' && event.target === event.currentTarget) {
      event.preventDefault()
      onRowEnter(row, event.currentTarget)
    }
  }

  return (
    <div data-slot="table-box" className="relative w-full rounded-xl border bg-card [overflow-x:clip]">
      {stale && <StaleBar />}
      <table aria-label={label} aria-busy={stale || undefined} className="w-full border-collapse text-sm">
        <thead className="sticky top-16 z-10 bg-muted [&_th:first-child]:rounded-ss-xl [&_th:last-child]:rounded-se-xl">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id} className="border-b">
              {group.headers.map((header) => {
                const meta = header.column.columnDef.meta
                const words = header.column.columnDef.header as string
                const hide = meta?.hideBelow && hideClass[meta.hideBelow]
                if (meta?.sort && onSort) {
                  return (
                    <SortableHead
                      key={header.id}
                      field={meta.sort}
                      sort={sort}
                      fallback={sortFallback}
                      onSort={(field) => onSort(nextSort(sort, field, sortFallback))}
                      numeric={meta.numeric}
                      className={cn(hide, meta.className)}
                    >
                      {words}
                    </SortableHead>
                  )
                }
                return (
                  <TableHead key={header.id} numeric={meta?.numeric} className={cn(hide, meta?.className)}>
                    {meta?.srHeader ? <span className="sr-only">{words}</span> : words}
                  </TableHead>
                )
              })}
            </tr>
          ))}
        </thead>
        <tbody className={cn('transition-opacity duration-150 [&_tr:last-child]:border-0', stale && 'opacity-55')}>
          {rows.map((row, index) => (
            <motion.tr
              key={row.id}
              {...(entering.has(row.id) ? rowEnter(index) : { initial: false })}
              tabIndex={onRowEnter ? 0 : undefined}
              onKeyDown={enter(row.original)}
              data-state={activeId === row.id ? 'selected' : undefined}
              className="border-b transition-colors duration-100 hover:bg-muted/50 focus-visible:bg-muted/60 data-[state=selected]:bg-primary/8"
            >
              {row.getVisibleCells().map((cell) => {
                const meta = cell.column.columnDef.meta
                return (
                  <TableCell
                    key={cell.id}
                    numeric={meta?.numeric}
                    className={cn(meta?.hideBelow && hideClass[meta.hideBelow], meta?.className)}
                  >
                    <FlexRender cell={cell} />
                  </TableCell>
                )
              })}
            </motion.tr>
          ))}
        </tbody>
      </table>
      {footer && <TableFooter>{footer}</TableFooter>}
    </div>
  )
}
