type Page<Row> = { data: Row[]; meta: { next_cursor: string | null } }

/** Every row of a cursor list, for a picker that must offer them all. */
export async function allPages<Row>(read: (cursor: string | null) => Promise<Page<Row>>): Promise<Row[]> {
  const rows: Row[] = []
  let cursor: string | null = null
  do {
    const page: Page<Row> = await read(cursor)
    rows.push(...page.data)
    cursor = page.meta.next_cursor
  } while (cursor !== null)
  return rows
}

/** `?cursor=…&per_page=…`, or nothing. */
export function pageQuery(cursor: string | null, perPage?: number): string {
  const query = new URLSearchParams()
  if (cursor) query.set('cursor', cursor)
  if (perPage) query.set('per_page', String(perPage))
  const text = query.toString()
  return text ? `?${text}` : ''
}
