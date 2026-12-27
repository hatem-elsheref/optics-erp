import { columnVisibilityFeature, tableFeatures, useTable, type ColumnDef, type RowData } from '@tanstack/react-table'
import { useCallback, useMemo, useState, type ReactNode } from 'react'

/**
 * A column of a `DataTable`. The rows come from the server already sorted and paged, so the table only lays them out:
 * `sort` names the API's sort field when the header sorts.
 */
export type Column<Row> = {
  id: string
  /** Words: the header, the column menu entry and the card's label. */
  header: string
  cell: (row: Row) => ReactNode
  /** The API's sort field (`name`; `-name` is the same, descending). */
  sort?: string
  /** Figures: end-aligned and tabular. */
  numeric?: boolean
  /** Hidden in the table below this width (the card still shows it). */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl'
  /** Can be switched off in the column menu. Off for the lead column and the actions. */
  hideable?: boolean
  /** The header is for screen readers only (the actions column). */
  srHeader?: boolean
  /** Its place on a phone card: the title line, the end of it (actions), a labelled fact (default), or left out. */
  card?: 'title' | 'end' | 'fact' | 'none'
  className?: string
}

export type ColumnMeta = Pick<Column<unknown>, 'numeric' | 'hideBelow' | 'srHeader' | 'card' | 'sort' | 'className'> & {
  render?: (row: never) => ReactNode
}

function renderCell({ row, column }: { row: { original: unknown }; column: { columnDef: { meta?: ColumnMeta } } }) {
  return (column.columnDef.meta?.render as ((row: unknown) => ReactNode) | undefined)?.(row.original) ?? null
}

const features = tableFeatures({ columnVisibilityFeature, columnMeta: {} as ColumnMeta })

type Visibility = Record<string, boolean>

const storageKey = (tableId: string) => `optics.table.${tableId}.columns`

function readVisibility(tableId: string): Visibility {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(tableId)) ?? '{}') as unknown
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? (saved as Visibility) : {}
  } catch {
    return {}
  }
}

/**
 * The columns of one table, with which are switched on: kept per table in this browser (`optics.table.<id>.columns`).
 * The page holds it so the toolbar's column menu and the table share it.
 */
export function useColumns<Row extends RowData>(
  tableId: string,
  columns: Column<Row>[],
  rows: readonly Row[],
  rowId: (row: Row) => string,
) {
  const [visibility, setVisibilityState] = useState<Visibility>(() => readVisibility(tableId))

  const setVisibility = useCallback(
    (next: Visibility) => {
      setVisibilityState(next)
      try {
        localStorage.setItem(storageKey(tableId), JSON.stringify(next))
      } catch {
        // Kept for this visit only.
      }
    },
    [tableId],
  )

  const defs = useMemo<ColumnDef<typeof features, Row>[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        header: column.header,
        // One function for every column: TanStack renders a function cell as a component, so a new one each render
        // would remount the row's contents (and lose the focus of its ⋮ button). What to draw travels in `meta`.
        cell: renderCell,
        enableHiding: column.hideable ?? false,
        meta: {
          numeric: column.numeric,
          hideBelow: column.hideBelow,
          srHeader: column.srHeader,
          card: column.card,
          sort: column.sort,
          className: column.className,
          render: column.cell as (row: never) => ReactNode,
        },
      })),
    [columns],
  )

  const table = useTable({
    features,
    columns: defs,
    data: rows as Row[],
    getRowId: rowId,
    state: { columnVisibility: visibility },
    onColumnVisibilityChange: (updater) => setVisibility(typeof updater === 'function' ? updater(visibility) : updater),
  })

  const hideable = columns.filter((column) => column.hideable)
  const isShown = (id: string) => visibility[id] !== false
  const toggle = (id: string) => setVisibility({ ...visibility, [id]: !isShown(id) })
  const reset = () => setVisibility({})

  return { table, hideable, isShown, toggle, reset, changed: hideable.some((column) => !isShown(column.id)) }
}

export type ColumnsState<Row extends RowData> = ReturnType<typeof useColumns<Row>>
