import type { Paged } from './paging'

/** Every row of a numbered list, for a picker that must offer them all. */
export async function allPages<Row>(read: (page: number) => Promise<Paged<Row>>): Promise<Row[]> {
  const first = await read(1)
  const rows = [...first.data]
  for (let page = 2; page <= first.meta.last_page; page++) rows.push(...(await read(page)).data)
  return rows
}
