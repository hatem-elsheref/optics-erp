import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query'

type Page<Row> = { data: Row[]; meta: unknown }

const isPaged = <Row>(value: unknown): value is InfiniteData<Page<Row>> =>
  typeof value === 'object' && value !== null && Array.isArray((value as InfiniteData<unknown>).pages)

/**
 * Changes the rows of every paged list cached under `key` (each search and filter has its own), so a write shows at
 * once in whichever list is on screen. Plain lists and details under the same key are left to the refetch.
 */
export function patchPages<Row>(client: QueryClient, key: QueryKey, change: (rows: Row[]) => Row[]): void {
  client.setQueriesData<unknown>({ queryKey: key }, (old: unknown) =>
    isPaged<Row>(old) ? { ...old, pages: old.pages.map((page) => ({ ...page, data: change(page.data) })) } : old,
  )
}
