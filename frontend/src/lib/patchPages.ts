import type { QueryClient, QueryKey } from '@tanstack/react-query'

type Page<Row> = { data: Row[]; meta: unknown }

const isPage = <Row>(value: unknown): value is Page<Row> =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as Page<unknown>).data) &&
  typeof (value as Page<unknown>).meta === 'object'

/**
 * Changes the rows of every list page cached under `key` (each search, filter and page has its own), so a write shows
 * at once in whichever page is on screen. Plain lists and details under the same key are left to the refetch.
 */
export function patchPages<Row>(client: QueryClient, key: QueryKey, change: (rows: Row[]) => Row[]): void {
  client.setQueriesData<unknown>({ queryKey: key }, (old: unknown) =>
    isPage<Row>(old) ? { ...old, data: change(old.data) } : old,
  )
}

/** The cached list pages under `key`, newest reads first; for a detail that can show a row at once. */
export function findInPages<Row>(client: QueryClient, key: QueryKey, match: (row: Row) => boolean): Row | undefined {
  for (const [, data] of client.getQueriesData<unknown>({ queryKey: key })) {
    if (isPage<Row>(data)) {
      const found = data.data.find(match)
      if (found) return found
    }
  }
  return undefined
}
