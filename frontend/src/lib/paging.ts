/** Numbered pages, as every list endpoint answers (`page`, `per_page` in; `meta` out). */
export type PageMeta = {
  current_page: number
  per_page: number
  total: number
  last_page: number
  /** Null on an empty page. */
  from: number | null
  to: number | null
}

export type Paged<Row> = { data: Row[]; meta: PageMeta }

/** The sizes a page may have (backend `per_page` rule) and the default. */
export const PAGE_SIZES = [10, 15, 25, 50, 100] as const
export const DEFAULT_PAGE_SIZE = 15

export const isPageSize = (value: number): boolean => (PAGE_SIZES as readonly number[]).includes(value)

/** `path?a=1&b=2`, leaving out empty values. */
export function withQuery(path: string, params: Record<string, string | number | undefined | null>): string {
  const query = new URLSearchParams()
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') query.set(name, String(value))
  }
  const text = query.toString()
  return text ? `${path}?${text}` : path
}

export type PageSlot = number | 'gap'

/**
 * The page links to show: always the first and last, the current one with `around` on each side, and a gap where
 * pages are left out (`1 … 4 5 6 … 16`). A gap never stands for a single page: that page is shown instead.
 */
export function pageSlots(current: number, last: number, around = 1): PageSlot[] {
  if (last <= 1) return [1]
  const shown = new Set<number>([1, last])
  for (let page = current - around; page <= current + around; page++) {
    if (page >= 1 && page <= last) shown.add(page)
  }
  const sorted = [...shown].sort((a, b) => a - b)
  const slots: PageSlot[] = []
  sorted.forEach((page, index) => {
    const before = sorted[index - 1]
    if (before !== undefined) {
      if (page - before === 2) slots.push(before + 1)
      else if (page - before > 2) slots.push('gap')
    }
    slots.push(page)
  })
  return slots
}
