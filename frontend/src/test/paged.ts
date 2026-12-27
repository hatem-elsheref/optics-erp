import { HttpResponse } from 'msw'

import type { PageMeta } from '@/lib/paging'

/** A numbered page's `meta`, as the list endpoints answer: `total` rows, `per_page` to a page, this `page`. */
export function meta({ total, page = 1, perPage = 15 }: { total: number; page?: number; perPage?: number }): PageMeta {
  const last = Math.max(1, Math.ceil(total / perPage))
  const from = total === 0 || page > last ? null : (page - 1) * perPage + 1
  return {
    current_page: page,
    per_page: perPage,
    total,
    last_page: last,
    from,
    to: from === null ? null : Math.min(total, page * perPage),
  }
}

/** A list answer: these rows as one page; by default the only page, with `total` the rows given. */
export const paged = <Row>(data: Row[], options: { total?: number; page?: number; perPage?: number } = {}) =>
  HttpResponse.json({ data, meta: meta({ total: options.total ?? data.length, ...options }) })

/**
 * A list request's query string as an object, without the default page (`page=1`, `per_page=15`), so a test can say
 * what was filtered without repeating the paging.
 */
export function listQuery(request: Request): Record<string, string> {
  const query = Object.fromEntries(new URL(request.url).searchParams)
  if (query.page === '1') delete query.page
  if (query.per_page === '15') delete query.per_page
  return query
}
