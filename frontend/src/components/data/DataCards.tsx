import { FlexRender, type RowData } from '@tanstack/react-table'
import { motion } from 'motion/react'

import { rowEnter } from '@/lib/motion'
import { cn } from '@/lib/utils'

import type { DataTableProps } from './DataTable'
import { StaleBar, TableFooter } from './TableChrome'
import { look } from './tableLook'

/**
 * A table on a phone: each row a card. The title column(s) lead, the actions sit at the top end, and the other
 * columns that are switched on become labelled facts in two columns. Enter on a card does what Enter on a row does.
 */
export function DataCards<Row extends RowData>({
  columns,
  label,
  stale,
  onRowEnter,
  activeId,
  entering,
  footer,
}: DataTableProps<Row> & { entering: Set<string> }) {
  const rows = columns.table.getRowModel().rows

  return (
    <div className={look.cards}>
      {stale && <StaleBar />}
      <ul
        aria-label={label}
        aria-busy={stale || undefined}
        className={cn(look.cardList, 'transition-opacity duration-150', stale && 'opacity-55')}
      >
        {rows.map((row, index) => {
          const cells = row.getVisibleCells()
          const place = (cell: (typeof cells)[number]) => cell.column.columnDef.meta?.card ?? 'fact'
          const title = cells.filter((cell) => place(cell) === 'title')
          const end = cells.filter((cell) => place(cell) === 'end')
          const facts = cells.filter((cell) => place(cell) === 'fact')
          return (
            <motion.li
              key={row.id}
              {...(entering.has(row.id) ? rowEnter(index) : { initial: false })}
              tabIndex={onRowEnter ? 0 : undefined}
              onKeyDown={(event) => {
                if (onRowEnter && event.key === 'Enter' && event.target === event.currentTarget) {
                  event.preventDefault()
                  onRowEnter(row.original, event.currentTarget)
                }
              }}
              data-state={activeId === row.id ? 'selected' : undefined}
              className={cn(
                'flex flex-col gap-3 p-4 text-sm outline-none focus-visible:bg-muted/60 data-[state=selected]:bg-primary/8',
                look.card,
              )}
            >
              <div className="flex min-w-0 items-start gap-2">
                <div className="min-w-0 flex-1">
                  {title.map((cell) => (
                    <FlexRender key={cell.id} cell={cell} />
                  ))}
                </div>
                {end.map((cell) => (
                  <div key={cell.id} className="-me-2 -mt-1 shrink-0">
                    <FlexRender cell={cell} />
                  </div>
                ))}
              </div>
              {facts.length > 0 && (
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                  {facts.map((cell) => (
                    <div key={cell.id} className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{cell.column.columnDef.header as string}</dt>
                      <dd className="mt-0.5 min-w-0 break-words">
                        <FlexRender cell={cell} />
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </motion.li>
          )
        })}
      </ul>
      {footer && <TableFooter>{footer}</TableFooter>}
    </div>
  )
}
